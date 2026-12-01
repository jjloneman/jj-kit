---
type: Decision
title: How the actions' own dependencies are pinned
description:
  Every third-party action the kit's actions and jj-kit's workflows use is
  pinned by full commit SHA with its exact tag in a comment, which Renovate's
  built-in `github-actions` manager reads and updates; not by tag, which the
  upstream can move under every consumer at once.
tags:
  - actions
  - changesets
  - consumers
  - dogfooding
  - github-actions
  - pinning
  - renovate
  - setup-action
  - supply-chain
  - testing
sources:
  - id: gh-actions-lock
    resource: https://github.com/github/gh-actions-lock
    title: github/gh-actions-lock, the lockfile CLI extension
  - id: github-actions-hardening
    resource: https://docs.github.com/en/actions/reference/security/secure-use#using-third-party-actions
    title: GitHub Docs, secure use of third-party actions
  - id: github-immutable-releases
    resource: https://docs.github.com/en/code-security/supply-chain-security/understanding-your-software-supply-chain/immutable-releases
    title: GitHub Docs, immutable releases
  - id: github-workflow-lockfiles
    resource: https://docs.github.com/en/actions/concepts/security/workflow-dependency-lockfiles
    title: GitHub Docs, workflow dependency lockfiles
  - id: github-workflow-syntax
    resource: https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax
    title: GitHub Docs, workflow syntax
  - id: renovate-github-actions
    resource: https://docs.renovatebot.com/modules/manager/github-actions/
    title: Renovate, the github-actions manager
  - id: tj-actions-advisory
    resource: https://github.com/advisories/GHSA-mrrh-fwg8-r2c3
    title: GitHub Advisory GHSA-mrrh-fwg8-r2c3, tj-actions/changed-files
status: stable
generated: { by: claude-code/claude-opus-5-5, at: 2026-11-30T23:49:12Z }
verified: { by: human:jjloneman, at: 2026-12-01T00:08:16Z }
---

# How the actions' own dependencies are pinned

- A consumer pins each kit action by SHA (see
  [How the actions are versioned](action-versions.md)), but a composite action's
  own `uses:` steps resolve when it runs.
- With those steps pinned by tag, a moved or compromised upstream tag reaches
  every consumer at once, whatever the consumer pinned.
- **A tag in `uses:` is a git ref, not a version:** anyone who can push to the
  action's repo can point it at other code, and every workflow pinned to it runs
  that code with no change of its own.
  - In March 2025, attackers moved several of `tj-actions/changed-files`'
    version tags to a commit that printed the runner's secrets into the workflow
    logs[^tj-actions-advisory].
- **A full commit SHA is the only `uses:` ref that can't be moved.**

## Decision

- **As of 2026-11-27,** from `actions/*/action.yml` and `.github/workflows/`.
- **Every third-party action is pinned by full commit SHA, with its exact tag in
  a comment:**

  ```yaml
  uses: actions/setup-node@<sha> # v7.1.0
  ```

  - The SHA is the commit the tag points to, peeled for an annotated tag, such
    as `pnpm/action-setup`'s and `changesets/action`'s.
  - **Rejected: pinning by tag**, such as `@v7.1.0`, which the upstream can move
    to any commit[^github-actions-hardening].
  - **The comment is a convention, not something GitHub reads:** a SHA says
    nothing about which release it is, so the comment carries the version for
    reviewers and for Renovate, and only `check-action-pins.sh` checks that the
    two agree.
  - **Rejected: pinning by tag only where the release is immutable.**
    - An immutable release's tag can't be moved or
      deleted[^github-immutable-releases], but the action's own repo opts in,
      and only for releases after it does.
    - As of 2026-11-28, three of the five pinned releases are immutable, per the
      releases API's `immutable` field: `setup-node` v7.1.0, `pnpm/action-setup`
      v6.1.1 and `changesets/action` v2.1.2; `checkout` v7.0.1 and
      `upload-artifact` v7.0.2 aren't.
    - Nothing in `uses:` shows or enforces it, so a tag pin would need a list of
      trusted actions, kept by hand, and would lose its protection silently if
      an action stopped opting in.
  - **Rejected: a workflow lockfile, for now**, which the same docs recommend
    over SHA pins for a repo that can adopt one.
    - It's `.github/workflows/actions.lock`, written by the `gh actions-lock`
      CLI extension, and covers the actions an action itself
      uses[^github-workflow-lockfiles], so `uses:` could go back to readable
      tags.
    - It protects only the repo that adopts it, and a composite action can't
      carry a lockfile of its own yet[^gh-actions-lock]: a consumer with no
      lockfile still runs whatever the kit's `action.yml` names, so the kit's
      actions keep SHA pins either way.
    - It works alongside SHA pins: with GitHub's SHA-pinning policy on,
      `gh actions-lock` leaves them in place, and Renovate regenerates the
      lockfile whenever it bumps an action[^renovate-github-actions].
    - It doesn't follow a `./` local action, and one that uses remote actions,
      as each of jj-kit's workflows does through `./actions/setup`, blocks the
      lockfile until it's moved to `$/` or ignored.
      - `uses: $/<path>` is runner syntax that runs the action from the
        workflow's own commit, with no checkout first[^github-workflow-syntax].
    - Adopting it, `$/` included, is a change across the owner's repos of its
      own, so it's tracked apart from this record.

- **Two checks enforce it:**
  - the ESLint rule `jj-kit/pinned-uses`, from `jj-kit-eslint-plugin`, which
    `jj-kit-eslint-config` turns on for GitHub's YAML ([#10]), fails a `uses:`
    that's neither a local path, an image pinned by `sha256` digest nor a full
    SHA with its `# vX.Y.Z` on the same line;
    - it reads through an anchor or a tag on the key or the value, and reports
      an alias, which it can't follow to its anchor, and an empty value;
    - it skips a mapping or a sequence, which GitHub never reads as `uses:`, so
      it's some other key, such as an input named `uses`;
    - a pin's owner, repo and path segments are `[\w.-]`, but not `.` or `..`;
    - a local path may run through a dot folder, such as
      `./.github/workflows/ci.yml`, where GitHub keeps reusable workflows, but
      not through a `.` or `..` segment;
  - `.github/scripts/check-action-pins.sh`, a step of `ci.yml`'s
    `🧹 Lint & format`, asks GitHub for each tag's commit and fails a SHA that
    doesn't match, such as a SHA copied from the wrong tag or repo.
    - It reads the same tracked files the ESLint rule lints, `.yml` or `.yaml`,
      and reads each `uses:` through `yq` v4, a real YAML parse, so every form
      the rule accepts is checked: quoted or tagged keys, values on the next
      line, flow mappings and CRLF endings, but not text in a `run: |` block.
    - It fails closed: a third-party pin it can't read, or a file `yq` can't
      parse, fails the step.
      - It reads a pin's owner, repo and path with the rule's characters, under
        `LC_ALL=C`, and any scalar but a plain, quoted or tagged plain one as a
        pin it can't read, since a block scalar's comment sits on the line above
        the value, and `yq` names a tagged quoted or block scalar's style
        `<unknown>`.
    - **It skips what isn't a third-party pin**: an alias, a local path and a
      `docker://` image, whose form the rule judges in the same job, and a
      mapping or a sequence, as the rule does.
    - **Rejected: reading pins with bash regexes,** which missed four forms the
      rule accepts and failed `uses:` text in a `run: |` block, on a 21-case
      corpus run on 2026-11-28 ([#10]).
    - **Rejected: a Node script on `yaml-eslint-parser`,** the rule's own
      parser, which read the corpus as well but adds a root dependency, and
      couldn't move into a kit action, whose consumers' runners have no
      `node_modules`; `require-changeset` already reads YAML through the
      runners' `yq`.
  - **`pinned-uses.agreement.test.ts`, in `jj-kit-eslint-plugin`, runs both over
    one set of `uses:` forms** ([#55]), so neither can drift from the other, as
    they had during [#10]'s review.
    - It runs the whole script, through its shebang, in a scratch git repo per
      fixture, with a fake `gh` that logs each lookup and prints the fixtures'
      one SHA, so it runs offline; it needs the real `yq` v4 and bash 4 or
      later, and fails rather than skipping without them.
    - As of 2026-11-30, the two are meant to differ only where:
      - the script skips an alias, a local path or an image, whose form the rule
        judges;
      - the rule's parser refuses a duplicate key or lone `\r` line endings,
        which `yq` reads;
      - the tag comment follows a bare anchor or tag on the key's line, above
        the value, which `yq` gives the value and the rule rejects;
      - the script fails a tagged quoted value closed, which the rule accepts;
      - only the script sees that a SHA isn't its tag's commit.
    - Both check an input named `uses`, such as under `with:`, as a pin when its
      value is a string or empty, since neither can tell it from a step's.
    - **Rejected: fixture files on disk**, which `pnpm lint` would run the rule
      over and Prettier would rewrite; the fixtures are inline in the test.
    - **Rejected: porting the rule's local-path and image checks to bash**,
      whose regexes have no lookahead, for forms the rule already fails in the
      same job.
  - **Rejected: a workflow auditor such as zizmor**, for now; it audits much
    more than pins, and adopting it is a CI change of its own.

- **jj-kit's own workflows pin the same way**, such as `actions/checkout` in
  `ci.yml` and `release.yml`.
  - `release.yml`'s jobs hold `id-token: write` and write access, so a moved tag
    there could publish to npm.
  - **Rejected: pinning only the actions**, which leaves the jobs with the most
    access on tags.
- **The kit's own actions stay local paths** in jj-kit's workflows,
  `./actions/<name>`, so a PR's CI runs them as that PR changes them.
- **Renovate's built-in `github-actions` manager reads these pins and proposes
  their updates**[^renovate-github-actions].
  - Checked on 2026-11-27 with Renovate 44.255.2, in a `--platform=local` dry
    run:
    - on the branch, it read every pin in the three actions and the two
      workflows, with no update proposed;
    - in a scratch copy with `setup-node` set back to v7.0.0 and the three
      `changesets/action` pins to v2.1.1, it proposed v7.1.0 and v2.1.2 at their
      tags' commits;
    - all three `changesets/action` pins went to one branch,
      `renovate/changesets-action-2.x`, so no `packageRules` group is needed to
      keep them together.
    - A lookup dry run stops before writing a branch, so the rewrite of the SHA
      and its comment wasn't run; it rests on Renovate's docs.
  - As of 2026-11-27, Renovate doesn't run on jj-kit, so the pins are bumped by
    hand until it does.

## Why

- A consumer's SHA pin of a kit action then freezes every action step it runs,
  so a new upstream step reaches a consumer only through a kit release they
  take.
  - The tools those steps download, such as Node and pnpm, are pinned by version
    instead, and `@changesets/cli` is whatever the consumer installed.
- The tag comment keeps the version readable in review, and is what Renovate
  reads to find the next release.

## Consequences

- Each pin bump in an `action.yml` changes a file that action ships, so it needs
  a changeset releasing that action, a Renovate PR's included.
- A bump in a workflow alone ships nothing: a Renovate PR passes the
  `🦋 Changeset` check with no changeset, and any other PR takes an empty one.
- A bump also updates each comment or doc that describes the current pin, but
  leaves dated statements and record sources, which name the version they were
  checked against, until their claim is re-checked.
- Sub-actions of one repo share a SHA and move together.

## Links

- [#39], which pinned them.
- [#24], which added the Renovate preset for consumers' pins of the kit's
  actions.
- [#55], which runs both checks over one set of fixtures.

[^github-actions-hardening]:
    For a repo that can't adopt a workflow lockfile, the docs advise pinning an
    action to a full-length commit SHA, or to a tag only if you trust its
    creator, since a tag can be moved or deleted.

[^renovate-github-actions]:
    The manager reads a SHA-pinned action's version from a comment such as
    `# v4.0.0` and updates the SHA to the tag it names; a bare SHA pin with no
    version comment is disabled by default. When a repo has a
    `.github/workflows/actions.lock`, Renovate regenerates it with
    `gh actions-lock` whenever it updates an action.

[^gh-actions-lock]:
    The extension's README says composite actions can't carry their own lockfile
    yet, and that reusable workflows from other repos aren't locked.

[^github-workflow-syntax]:
    A `$/` path resolves to the repo at the commit of the running workflow or
    action, takes no `@ref`, and needs no checkout; a `./` path reads the
    checked-out workspace.

[^github-immutable-releases]:
    An immutable release's assets and git tag can't be changed after it's
    published; a repo or organization admin enables it, and it applies only to
    later releases.

[^github-workflow-lockfiles]:
    The lockfile records the resolved commit of each action a workflow uses,
    transitive dependencies included, and the docs say it supersedes SHA pinning
    for repos that adopt it.

[^tj-actions-advisory]:
    Between March 14 and 15, 2025, version tags were retroactively pointed at a
    malicious commit that dumped secrets from the runner's memory into the logs;
    the advisory counts over 23,000 affected repos.

[#10]: https://github.com/jjloneman/jj-kit/issues/10
[#24]: https://github.com/jjloneman/jj-kit/issues/24
[#39]: https://github.com/jjloneman/jj-kit/issues/39
[#55]: https://github.com/jjloneman/jj-kit/issues/55
