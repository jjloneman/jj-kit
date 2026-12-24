---
type: Decision
title: "How the actions' own dependencies are pinned"
description:
  "Every third-party action the kit's actions use is pinned by full commit SHA
  with its exact tag in a comment, which Renovate's built-in `github-actions`
  manager reads and updates, while jj-kit's workflows name exact tags that
  GitHub's workflow lockfile pins; never by a tag alone, which the upstream can
  move under every consumer at once."
tags:
  - actions
  - ci
  - container-images
  - eslint
  - github-actions
  - pinning
  - renovate
  - reusable-workflows
  - supply-chain
  - workflow-lockfile
sources:
  - id: gh-actions-lock
    resource: https://github.com/github/gh-actions-lock
    title: github/gh-actions-lock, the lockfile CLI extension
  - id: gh-actions-lock-verify
    resource: https://github.com/github/gh-actions-lock/blob/verify/v0.5.1/verify/README.md
    title: github/gh-actions-lock, the verify action
  - id: github-actions-hardening
    resource: https://docs.github.com/en/actions/reference/security/secure-use#using-third-party-actions
    title: GitHub Docs, secure use of third-party actions
  - id: github-enforce-lockfiles
    resource: https://docs.github.com/en/actions/how-tos/administer/enforce-workflow-lockfiles
    title: GitHub Docs, enforcing workflow lockfiles
  - id: github-get-commit
    resource: https://docs.github.com/en/rest/commits/commits#get-a-commit
    title: GitHub Docs, get a commit, with the `sha` media type
  - id: github-immutable-releases
    resource: https://docs.github.com/en/code-security/supply-chain-security/understanding-your-software-supply-chain/immutable-releases
    title: GitHub Docs, immutable releases
  - id: github-lock-how-to
    resource: https://docs.github.com/en/actions/how-tos/secure-your-work/lock-workflow-dependencies
    title: GitHub Docs, locking workflow dependencies
  - id: github-lockfiles-ga
    resource: https://github.blog/changelog/2026-10-28-github-actions-workflow-lockfiles-are-generally-available/
    title: GitHub Changelog, workflow lockfiles are generally available
  - id: github-workflow-lockfiles
    resource: https://docs.github.com/en/actions/concepts/security/workflow-dependency-lockfiles
    title: GitHub Docs, workflow dependency lockfiles
  - id: github-workflow-syntax
    resource: https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax
    title: GitHub Docs, workflow syntax
  - id: renovate-allowed-commands
    resource: https://docs.renovatebot.com/self-hosted-configuration/#allowedcommands
    title: Renovate, the allowedCommands admin option
  - id: renovate-docker-image
    resource: https://github.com/renovatebot/renovate/blob/45.28.5/lib/modules/manager/dockerfile/extract.ts
    title: Renovate 45.28.5, the Dockerfile manager's image reference reading
  - id: renovate-github-actions
    resource: https://docs.renovatebot.com/modules/manager/github-actions/
    title: Renovate, the github-actions manager
  - id: renovate-github-actions-extract
    resource: https://github.com/renovatebot/renovate/blob/45.28.5/lib/modules/manager/github-actions/extract.ts
    title: Renovate 45.28.5, the github-actions manager's extraction
  - id: renovate-github-actions-parse
    resource: https://github.com/renovatebot/renovate/blob/45.28.5/lib/modules/manager/github-actions/parse.ts
    title: Renovate 45.28.5, the github-actions manager's uses line parser
  - id: renovate-globs
    resource: https://docs.renovatebot.com/string-pattern-matching/
    title: Renovate, string pattern matching
  - id: renovate-post-upgrade-tasks
    resource: https://docs.renovatebot.com/configuration-options/#postupgradetasks
    title: Renovate, the postUpgradeTasks option
  - id: renovate-regex
    resource: https://docs.renovatebot.com/modules/manager/regex/
    title: Renovate, the regex custom manager
  - id: tj-actions-advisory
    resource: https://github.com/advisories/GHSA-mrrh-fwg8-r2c3
    title: GitHub Advisory GHSA-mrrh-fwg8-r2c3, tj-actions/changed-files
status: stable
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-24T18:53:07Z" }
verified:
  - { by: "human:jjloneman", at: "2026-12-14T19:57:20Z" }
  - { by: "human:jjloneman", at: "2026-12-16T16:16:00Z" }
  - { by: "human:jjloneman", at: "2026-12-24T19:10:48Z" }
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

- **As of 2026-12-10,** from `actions/*/action.yml` and `.github/workflows/`.
- **Every third-party action in an `action.yml` is pinned by full commit SHA,
  with its exact tag in a comment:**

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
  - **Rejected: a workflow lockfile in place of these pins:** it protects only
    the repo that adopts it, and a composite action can't carry a lockfile of
    its own yet[^gh-actions-lock], so a consumer with no lockfile still runs
    whatever the kit's `action.yml` names.

- **jj-kit's workflows name each third-party action by its exact tag, which
  GitHub's workflow lockfile pins** ([#42]):

  ```yaml
  uses: actions/checkout@v7.0.1
  ```

  - The lockfile is `.github/workflows/actions.lock`, written by the
    `gh actions-lock` CLI extension; it records each action's commit and its
    repo's IDs, and the actions an action itself uses, through their own SHA
    pins[^github-workflow-lockfiles].
  - **The runner enforces it:** a job whose action has no entry fails at that
    step, and a locked commit its ref no longer reaches is
    refused[^github-lock-how-to].
  - As of 2026-12-10 it's generally available on every
    plan[^github-lockfiles-ga], but `gh actions-lock` is pre-1.0, v0.5.1, and
    its README warns its format and flags may change[^gh-actions-lock].
  - **An exact tag is `vX.Y.Z`,** or one with a prefix, such as `verify/v0.5.1`;
    the tool narrows a partial tag such as `v4` to one when it first locks
    it[^github-lock-how-to].
  - **A reusable workflow call keeps a SHA pin with its comment**, since a
    caller's lockfile doesn't pin the call[^github-workflow-lockfiles]; the
    called workflow's steps are locked by the lockfile of the repo that defines
    it, so a reusable workflow the kit offers is locked by jj-kit's own
    ([#212]).
    - jj-kit's `scorecard-caller.yml` calls the kit's `scorecard.yml` by `./`,
      which the lockfile records with an empty entry, since the called file's
      steps sit under its own entry ([#162]).
    - So `scorecard.yml`'s steps stay exact tags, locked for every caller by
      jj-kit's lockfile, with no SHA pins of their own.
    - **jj-kit's three `okf-*-caller.yml` files call okf-tools' reusable
      workflows by SHA** ([#112]), with the tag in a comment, which `okf init`
      writes and alone moves; jj-kit's lockfile records each with an empty
      entry, as of 2026-12-16 (see
      [Why decisions and references are two OKF bundles](okf-bundles.md)).
    - **Rejected: SHA pins in `scorecard.yml` under GitHub's SHA-pinning
      policy**, which needs a repository setting changed, every workflow's pins
      rewritten and this record's rejection of SHA pins beside the lockfile
      reversed, for commits the lockfile already pins.
    - **Rejected: a second, lockfile-free repo for the workflow**, a new repo
      with its own settings, CI and release, for a gap the lockfile already
      closes.
  - **Rejected: SHA pins in the workflows beside the lockfile.**
    - Run on 2026-12-10, `gh actions-lock` rewrote each workflow's
      `actions/checkout@<sha> # v7.0.1` to `@v7.0.1`; only GitHub's SHA-pinning
      policy, off for jj-kit, keeps them, so every regeneration, Renovate's
      included, would fight them.
    - The lockfile already pins the same commit, and the runner checks it.
  - **Rejected: turning `jj-kit/pinned-uses` off for the workflows,** which
    drops its empty, alias and dot-segment checks there.
  - **Rejected: keeping `./actions/<name>` with `--ignore-local-actions`,**
    which leaves the actions `setup` uses unlocked in jj-kit's workflows.
  - Run on 2026-12-10, `gh actions-lock` left every `actions/*/action.yml`
    unchanged.

- **`🔒 Actions lockfile`, a required `ci.yml` job, runs GitHub's verify
  action**, `github/gh-actions-lock@verify/v0.5.1`, after a checkout.
  - It downloads the `gh-actions-lock` release its tag names and checks it
    against the checksums it ships, then runs `--verify`, which fails when the
    lockfile misses an action or a locked pin no longer verifies
    upstream[^gh-actions-lock-verify].
  - The action's own tag is locked like any other, so the CLI's version moves
    only with a lockfile change.
  - **Rejected: `gh extension install --pin v0.5.1` in the job,** which pins a
    movable release tag on a pre-1.0 binary with no checksum.
  - **Rejected: a step in `🧹 Lint & format`,** which avoids a ruleset change
    but ties a network check to the pnpm install and hides which check failed.
  - Its `GITHUB_TOKEN` reads public actions only; a private action from another
    repo would need an App token[^gh-actions-lock-verify].
  - The ruleset has no bypass, so a GitHub outage blocks every PR on it; the
    owner's way out is to drop it from `required_status_checks` and reapply.

- **"Require lockfile" is for jj-kit's repository only**, turned on by the owner
  once [#42] was closed.
  - It blocks a workflow the lockfile doesn't cover, one with no `uses:`
    included[^github-enforce-lockfiles].
  - **Rejected: turning it on account-wide,** which would block every repo not
    yet onboarded; GitHub's docs name enterprise, organization and repository
    policies, none for a personal account (unchecked).

- **jj-kit's own actions are `$/actions/<name>` in its workflows**, so a PR's CI
  runs them as that PR changes them.
  - `uses: $/<path>` is runner syntax that runs the action from the repo at the
    running commit, with no checkout first and no `@ref`, and needs no lockfile
    entry[^github-workflow-syntax].
  - A `./` local action that uses remote actions, as each of jj-kit's workflows
    did through `./actions/setup`, blocks the lockfile, since the tool doesn't
    follow `./`; `gh actions-lock --migrate-local-actions` rewrote them.

- **Two checks enforce it:**
  - the ESLint rule `jj-kit/pinned-uses`, from `jj-kit-eslint-plugin`, which
    `jj-kit-eslint-config` turns on for GitHub's YAML ([#10]), fails a `uses:`
    that's neither a local path, an image pinned by `sha256` digest nor a full
    SHA with its `# vX.Y.Z` on the same line;
    - it reads through an anchor or a tag on the key or the value to tell what a
      `uses:` names, reports one on a pin's line, as below, and reports an alias
      value, which it doesn't follow to its anchor, and an empty value;
    - **it reports a `uses` key written as an alias, and a `uses:` inside a
      mapping key, whatever the value** ([#143]), since neither Renovate nor the
      script reads either form, so an unpinned value there would pass both
      checks;
      - the script's `yq` reads an alias key by its anchor's name, not by what
        the anchor marks, so it reads `*uses :` alone, and checks its pin
        whatever `&uses` marks, a stricter check that fails closed;
      - it resolves an alias key to the latest anchor of that name before it, as
        YAML does, across `---` too, as the YAML parser and `yq`'s `explode` do;
        an alias key with no anchor before it isn't resolved, which `yq`
        refuses, so the script fails the file;
      - **Rejected: making `yq` read them**, with `...` or `explode(.)`, which
        finds each in a probe, since the rule rejects every pin either would
        look up;
      - **Rejected: an agreement fixture alone for a mapping key**, since a SHA
        or kit pin with `uses:` on its own line after `?` passed the rule while
        the script never saw it;
      - **Rejected: resolving a value alias**, since its anchor is an anchored
        pin, which the rule already reports where it's written;
    - it skips a mapping or a sequence, which GitHub never reads as `uses:`, so
      it's some other key, such as an input named `uses`, unless its key is an
      alias or sits in a mapping key, as above;
    - a pin's owner, repo and path segments are `[\w.-]`, but not `.` or `..`;
    - a local path may run through a dot folder, such as
      `./.github/workflows/ci.yml`, where GitHub keeps reusable workflows, but
      not through a `.` or `..` segment;
    - a local path is `./<path>` or `$/<path>`, and a bare `$/` or one with an
      `@ref` is reported;
    - **a third-party pin passes only as Renovate's github-actions manager reads
      it** ([#142]): the manager reads `uses:` one line at a time, never through
      a YAML parse, so a pin in any other form never moves;
      - as read on 2026-12-11 from Renovate 45.28.5's
        `parse.ts`[^renovate-github-actions-parse], a line must match
        `^\s+(?:-\s+)?uses\s*:\s*(.+)$`, the comment starts at the first ` #`,
        and the value is unquoted with no escape decoded; its YAML parse reads
        containers, services and runners, never `uses:`;
      - so the rule compares the source text from the start of the key's line to
        the value's end with that shape, the value bare or quoted, and wants a
        space right before the tag's `#`; a quoted, tagged or anchored key, a
        tag, anchor or escape on the value, a value on the next line, a one-line
        flow mapping, an explicit key, a key at the line's start and a tab right
        before the `#` are each reported, with a message naming the plain form;
      - under `lockfile`, an exact tag is held to the same line, with nothing
        after it but a ` #` comment, since the manager reads the tag the same
        way;
      - the line starts after the last `\n` before the key, not at its
        `loc.line`, since ESLint also breaks lines at U+2028;
      - a differential probe of the rule against a hand transcription of those
        regexes, over 48 forms, found 22 the rule passed and the manager skipped
        before the change, and none either way after it; no Renovate run backs
        it, and Renovate runs the regexes on RE2, whose `\s` differs from
        JavaScript's only for characters such as U+FEFF and U+2028;
      - **an image pinned by digest is held to the same line** ([#171]), with
        nothing after it but a ` #` comment, under `lockfile` too: the manager
        sends a step's `docker://` value through the same `parseUsesLine`, its
        YAML parse never reads one, and under a lockfile only action and
        workflow pins are left to the lockfile, as read on 2026-12-12 from
        Renovate 45.28.5's `extract.ts`[^renovate-github-actions-extract];
        - a differential probe over 23 image forms in both `lockfile` modes
          found 12 the rule passed and the manager read wrong or not at all, and
          none after the change; the rule's tests cover each, and the agreement
          test samples six, each with a script difference, since the script
          skips images;
      - **an image passes only when Renovate moves it on purpose** ([#179]): a
        digest update within its tag, and a separate major update to move a
        version tag, as read on 2026-12-13 from Renovate 45.28.5's
        `splitImageParts`, lookup and Docker datasource[^renovate-docker-image];
        so, once its line passes, each of these is reported with its own
        message:
        - **no tag, an empty one or `latest`** (`imageTag`): with no tag the
          lookup asks for a digest update with no new value, and the Docker
          datasource looks it up as `latest`'s; `latest` fails docker
          versioning's `isValid` and gets the same digest-only update; either
          can move a major version in a PR that reads as a digest bump;
        - **a `$` anywhere** (`imageVariable`), a shell variable or a `${{ }}`
          expression: the Dockerfile manager's `getDep` skips it as
          `contains-variable`, apart from a whole `${VAR:-<image>}` default,
          which `DOCKER_PIN` never matches; a consumer's `registryAliases` entry
          naming the variable lets Renovate read it, but the rule still reports
          it, since the reference only works under that config;
        - **a name under `jjloneman/jj-kit`, in any case** (`imageKit`): the kit
          preset's `matchPackageNames` globs match an image's package name, the
          name before its tag, and turn the github-actions manager off; a name
          under a registry or an `amd64/` prefix keeps that prefix, so it
          doesn't match and passes;
        - an empty name, `docker://:<tag>@…`, which Renovate skips as an invalid
          name, isn't read as a digest pin at all, so it's reported as unpinned;
        - a differential probe of the rule against a hand transcription of those
          functions, over 32 images in both `lockfile` modes, found 18 per mode
          the rule passed and Renovate skipped or moved to `latest`, and none
          after the change; the kit match is a regex, which differs from
          Renovate's minimatch globs only on names Docker can't run, such as
          `jjloneman/jj-kit/`;
        - **Rejected: passing a bare digest**, as [#171] did, since it follows
          `latest`; this replaces that rejection of requiring a tag, which only
          left which images pass to [#179];
        - **Rejected: reporting every tag docker versioning can't read**, such
          as `stable` or `bookworm-slim`, which take the same digest-only path
          as `latest` but often name a fixed line, so they'd be over-reported;
          `latest` is the one tag Renovate itself falls back to;
        - **Rejected: letting Renovate update a kit image**, by adding
          `matchDepTypes` to the preset's rule, since jj-kit publishes no image
          and every consumer reads the preset from `main`; the rule assumes a
          consumer extends the preset, as its `kit` message does;
      - **Rejected: reporting only the forms [#142] named**, since the probe
        found a tab before the `#`, a flow mapping, an explicit key and a key at
        the line's start skipped too;
      - **Rejected: checking node shapes**, such as a tag, an anchor or a quoted
        key, which misses a flow mapping, a value on the next line and a tab
        before the `#`;
      - **Rejected: running Renovate's own parser in the rule**, which would
        make Renovate a dependency of the plugin;
      - **Rejected: one written-form check for kit and third-party pins**, since
        the kit's preset reads a tagged or anchored key, a one-line flow mapping
        and a tab before the `#`, and the manager doesn't;
    - **a consumer's pin of a kit action passes with the action's own tag**,
      `jjloneman/jj-kit/actions/<name>@<sha> # <name>@<x.y.z>`, the form the
      kit's Renovate preset reads, but only when the comment's name is the
      path's, which the preset can't check ([#122]);
      - **a kit reusable workflow's call is held to the same form** ([#212]), as
        `jjloneman/jj-kit/.github/workflows/<name>.yml@<sha> # <name>@<x.y.z>`,
        `.yml` alone and no `.` in the name, which a second manager in the
        preset reads, limited to workflow files, since only a job calls one;
        - Checked on 2026-12-14 with Renovate 44.255.2, in a `--platform=local`
          lookup dry run of a scratch consumer: the second manager read a
          job-level `.github/workflows/setup.yml@<sha> # setup@0.1.0` and
          proposed `0.2.0` at the commit `setup@0.2.0` names, from that name's
          tags alone, and the built-in manager's copy of each job-level call was
          disabled by the preset's `packageRules`;
      - **the agreement test runs the preset's managers over the kit fixtures**
        ([#212]): each the rule passes matches exactly one manager, and each it
        refuses matches none but a named list of gaps, each a line the rule
        still fails, such as another name's tag, which the preset's RE2 match,
        with no backreference, can't tell apart;
      - the tag is an exact `x.y.z`, stricter than the preset, which also reads
        a prerelease and any spacing after the `#`;
      - **every other pin of a path in jj-kit's repo is reported** ([#131]),
        since the preset turns Renovate's built-in manager off for each, so it
        never moves: a kit pin with `# vX.Y.Z`, a tag the kit doesn't have; a
        kit exact tag, even under `lockfile`; and any path in another case, or
        outside `jjloneman/jj-kit/actions/<name>` and
        `jjloneman/jj-kit/.github/workflows/<name>.yml`, since Renovate matches
        the preset's package names case-insensitively[^renovate-globs];
      - **a kit pin passes only as the preset's one-line match reads it**: on
        the `uses:` line, bare or quoted, with no anchor, tag or escape on its
        value and its key unquoted, compared against the source text from the
        key's last four characters to the value's end ([#131]);
        - a tag or an anchor on the key passes, since the match, which runs over
          the whole file[^renovate-regex], isn't anchored to the line's start; a
          probe of the preset's match string on 2026-12-10 read it, and skipped
          a quoted key, a tag, anchor or escape on the value, and a value on the
          next line;
        - **Rejected: leaving those forms to the docs**, as `consuming.md` did,
          since a consumer's lint would still pass a pin that never moves;
        - **Rejected: checking the value node's tag and style alone**, which
          misses a quoted key, a value on the next line and an escape;
        - **Rejected: reading the preset's match string in the rule**, since the
          plugin ships without `renovate/actions.json`, and the match can't
          check the comment's name;
        - **Rejected: widening the preset instead**, since its RE2 match can't
          follow YAML, so it would only move the gap;
      - a kit path pinned any other way gets a message naming the kit's form,
        not `# vX.Y.Z`;
      - **Rejected: accepting any `# <x>@<x.y.z>` without checking the name**,
        since a mismatched comment is the one mistake only the rule can catch;
      - **Rejected: an owner or repo option, for a fork of the kit**, since the
        preset names `jjloneman/jj-kit` too;
    - **its `lockfile` option passes an exact tag too**, but not a reusable
      workflow call's; jj-kit's root `eslint.config.ts` turns it on for
      `.github/workflows/*.{yml,yaml}`, after `createConfig(…)`;
      - **Rejected: reading the lockfile from disk in the rule,** since an
        ESLint cache keyed on each file's content can't see a lockfile appear;
  - `.github/scripts/check-action-pins.sh`, a step of `ci.yml`'s
    `🧹 Lint & format`, asks GitHub for each tag's commit and fails a SHA that
    doesn't match, such as a SHA copied from the wrong tag or repo.
    - It reads the same tracked files the ESLint rule lints, `.yml` or `.yaml`,
      and reads each `uses:` through `yq` v4, a real YAML parse, so it reads a
      pin in any form, quoted or tagged keys, values on the next line, flow
      mappings and CRLF endings, but not text in a `run: |` block, a `uses:`
      inside a mapping key or an alias key whose anchor isn't named `uses`,
      which the rule reports ([#143]), and leaves the form to the rule.
    - It fails closed: a third-party pin it can't read, or a file `yq` can't
      parse, fails the step.
      - It reads a pin's owner, repo and path with the rule's characters, under
        `LC_ALL=C`, and any scalar but a plain, quoted or tagged plain one as a
        pin it can't read, since a block scalar's comment sits on the line above
        the value, and `yq` names a tagged quoted or block scalar's style
        `<unknown>`.
    - **It tells a missing tag from a lookup that failed** ([#152]): before, any
      failed `gh api` call read as `<repo> has no tag <tag>`, so GitHub's 503s
      on 2026-12-10 failed a PR's CI naming three tags that exist.
      - It reads the status from `gh`'s error line,
        `gh: <message> (HTTP <code>)` or `gh: HTTP <code>`, as `gh` v2.106.1
        writes it (`pkg/cmd/api/api.go`, read on 2026-12-10); a 404, a missing
        repo, or a 422, a missing tag, reads as `has no tag`, with `gh`'s line
        after it, since GitHub also answers 404 for a repo the token can't read.
      - It runs `gh` with `GH_DEBUG` emptied, since debug logs put request lines
        and the error body on stderr before the error (checked by a run on
        2026-12-10).
      - It asks for the bare SHA with `Accept: application/vnd.github.sha`
        (GitHub's Get a commit, `github-get-commit`), not `--jq .sha`, since
        `gh` runs a filter before naming the status, and fails on a body that
        isn't JSON, such as a gateway's HTML 502, with no `HTTP` in its error.
      - Any other failure `gh` exits 1 for, such as a 5xx, a rate limit or a
        network error, is tried 3 times in all, 2 seconds, then 4, apart, then
        fails as `couldn't look up <repo> <tag> after 3 tries: <gh's error>`;
        any other exit, such as 4 for no token, fails at once.
      - `check-action-pins.test.ts`, beside the agreement test, runs the script
        with a fake `gh` that answers from a list and a fake `sleep`, so it
        checks each path offline and without waiting.
      - **Rejected: `gh api -i` and the status line on stdout,** which works but
        puts headers before every answer's SHA too.
      - **Rejected: the error body's `status` field,** which a body that isn't
        JSON doesn't have.
      - **Rejected: retrying every failure,** since no token or no `gh` never
        passes on a retry, and would cost 6 seconds a pin.
        - A bad token's 401 is still retried, at the same cost: `gh` exits 1 for
          it as for a 5xx, and telling it apart needs a list of statuses not to
          retry, which a CI token that works on every other run doesn't earn.
    - It reads a kit pin's `# <name>@<x.y.z>` as the rule does, a reusable
      workflow's included, and looks up that tag on `jjloneman/jj-kit`; jj-kit's
      own workflows name its actions as `$/actions/<name>`, so only the
      agreement test reads one.
      - It fails every other pin of a path in jj-kit's repo, in any case, a
        locked exact tag included, as the rule does.
      - **How a pin is written, kit or third-party ([#142]), is the rule's
        alone**, as a `$/` path's form is: `yq` reads the parsed value, and a
        `sed` of the line `yq` names would read the wrong line after a U+2028 in
        a string, found by an edge-case pass on 2026-12-10 ([#131]); the
        agreement test names each such form as a difference.
      - Run on 2026-12-10, `gh api repos/jjloneman/jj-kit/commits/setup@0.2.0`
        returned the tag's commit, the `@` needing no escape.
    - **It skips what isn't a third-party pin**: an alias, a `./` or `$/` local
      path and a `docker://` image, whose form the rule judges in the same job,
      and a mapping or a sequence, as the rule does.
    - **It skips an exact tag in a workflow directly under `.github/workflows/`
      while `.github/workflows/actions.lock` is tracked**, which
      `🔒 Actions lockfile` checks; a reusable workflow call's tag still fails.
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
    - A fixture may name its file and be `locked`, which tracks a lockfile
      beside it and lints it with the root config's `lockfile` option, so a tag
      in a workflow, a workflow's subfolder and an `action.yml` are each
      checked.
    - As of 2026-12-11, the two are meant to differ only where:
      - the script skips an alias, a `./` or `$/` local path or an image, whose
        form the rule judges;
      - the rule takes its `lockfile` option from the config's glob and the
        script from a tracked lockfile, so a repo that sets one without the
        other gets a tag passed by one check and failed by the other;
      - the rule's parser refuses a duplicate key or lone `\r` line endings,
        which `yq` reads;
      - the tag comment follows a bare anchor or tag on the key's line, above
        the value, which `yq` gives the value and the rule rejects;
      - the rule rejects a pin written in a form Renovate can't read, which `yq`
        reads ([#142]); the test fails a fixture whose `script` difference says
        what the rule says, since a tagged quoted value and a locked workflow's
        exact tag as a block scalar, which the script fails closed, are now the
        rule's rejects too;
      - the rule reports a `uses:` inside a mapping key, which `yq` never
        reaches, and an alias key whose anchor marks `uses`, which `yq` reads
        only when the anchor is named `uses`; the script checks an alias key
        named `*uses` whatever its anchor marks, which the rule passes when it
        marks another key; and the rule passes an alias key with no anchor
        before it, which `yq` refuses ([#143]);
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

- **jj-kit's own workflows are locked as tightly as the actions**, by the
  lockfile rather than by SHA pins.
  - `release.yml`'s jobs hold `id-token: write` and write access, so a moved tag
    there could publish to npm.
  - `scorecard.yml`'s job holds `id-token: write` too, but runs
    `ossf/scorecard-action`, a Docker action whose image the action names by
    tag, `ghcr.io/ossf/scorecard-action:v2.6.0`, as of 2026-12-10, so the
    lockfile pins the action's commit but not the image.
    - `gh actions-lock` and its verify report it as a warning, which leaves
      `🔒 Actions lockfile` green, and neither `jj-kit/pinned-uses` nor
      `check-action-pins.sh` reads an action's image.
    - Accepted, since that token can't publish to npm, whose trusted publishers
      name `release.yml`, and the job has no `contents` write; the risk left is
      a forged Scorecard result and forged code-scanning alerts, through its
      `security-events: write` (see
      [How jj-kit scans its own security](security-scanning.md)).
    - Since `scorecard.yml` is the reusable workflow every public consumer
      calls, the same accepted risk reaches each caller's repo: a moved image
      tag could forge that repo's result and alerts, never publish its packages.
  - **Rejected: pinning only the actions**, which leaves the jobs with the most
    access on movable tags.
- **Renovate's built-in `github-actions` manager reads these pins and proposes
  their updates**[^renovate-github-actions].
  - With a lockfile, it regenerates it with `gh actions-lock` whenever it bumps
    an action, installing the extension itself unless `binarySource=global`; the
    feature is marked experimental[^renovate-github-actions].
  - The central Renovate runner, a personal project, uses Renovate's default
    binary source, so it needs no change: on 2026-12-23 its first actions PR,
    [#265], bumped three actions and updated `actions.lock` in the same commit,
    and `🔒 Actions lockfile` passed.
  - **The kit's preset for consumers' kit pins updates through `custom.regex`**,
    which doesn't regenerate a consumer's lockfile: Renovate's regeneration
    keeps only upgrades whose manager is `github-actions` (`getLockedUpgrades`
    in its `lib/modules/manager/github-actions/artifacts.ts`, read on
    2026-12-10).
  - **An opt-in second preset, `renovate/actions-lockfile.json`, reruns
    `gh actions-lock` after a kit bump** ([#104]):
    - a `postUpgradeTasks` entry for `custom.regex` and `jjloneman/jj-kit`, run
      once per branch, that installs the extension at `v0.5.1` and runs it with
      the flags Renovate's own regeneration passes, less `--json=findings`,
      committing only the lockfile[^renovate-post-upgrade-tasks];
    - it runs only on a self-hosted runner whose admin allows both commands and
      supplies a `GH_TOKEN`[^renovate-allowed-commands], so `consuming.md` lists
      those settings and keeps the manual rerun for a runner that can't;
    - a branch task runs from any of the branch's upgrades only from Renovate
      44.249.1, per the release notes of renovatebot/renovate's PRs 48090
      and 48091.
    - Run on 2026-12-10 in a scratch repo, with `gh-actions-lock` v0.5.1 and the
      preset's two commands: with no lockfile it exited 0 and wrote none; after
      a kit pin bump made as the custom manager makes one, it relocked the pin,
      and `--verify` passed.
    - **The central Renovate runner, a personal project, needs those admin
      settings before a consumer of it opts in**, though its own lockfile
      regeneration needs none; until then, such a consumer reruns
      `gh actions-lock --no-narrow` by hand.
    - **Rejected: the task in `actions.json` itself**: Renovate records an
      artifact error for each post-upgrade command its admin hasn't allowed,
      which would flag every kit bump for every consumer, lockfile or not.
    - **Rejected: grouping the kit's bumps with third-party action bumps**, so
      Renovate's own regeneration relocks them too, which happens only in a week
      when a third-party bump shares the branch.
    - **Rejected: pinning kit actions as `@<name>@<version>` refs** that the
      built-in manager might read: unchecked whether GitHub and
      `gh actions-lock` accept such a ref, and it splits consumers' pins into
      two forms.
    - **Rejected: a consumer CI job that relocks Renovate branches**, which
      needs a token whose push starts CI, and a workflow in every repo.
    - **Trade-off: the extension is pinned by a movable tag with no checksum**,
      which jj-kit's own CI rejects for its verify job; Renovate's own
      regeneration installs it the same way, and a post-upgrade task can't run
      the verify action.
    - The flags and `v0.5.1` are kept in step with Renovate's and the verify
      action's by hand.
  - Run on 2026-12-10 in a scratch repo, `gh actions-lock` v0.5.1 left a kit
    pin, `jjloneman/jj-kit/actions/setup@<sha> # setup@0.1.0`, as it was, and
    locked `setup`'s own actions through that SHA.
    - **A later plain run can rewrite a kit pin**: when the pin's commit also
      carries a package's tag, such as `setup@0.2.0`'s commit with
      `@jjloneman/jj-kit-tsconfig@0.1.0`, the lockfile records one such tag as
      the pin's `ref`, and a second plain run, on 2026-12-10, rewrote the pin to
      `setup@@jjloneman/jj-kit-changesets-changelog@0.1.1`, a ref the tool
      reports the Actions backend rejects.
    - `--no-narrow`, which Renovate's own regeneration and the lockfile preset
      pass, left it as it was, so `consuming.md` has every run after the first
      pass it.
    - Whether the runner accepts a lockfile entry whose `ref` holds such a tag
      is unchecked: `gh actions-lock --verify` passes it, but no workflow has
      run on one.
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
      and its comment was first seen on 2026-12-23, in [#265].
  - Since 2026-12-23 the owner's central Renovate runner, which [#153] readied
    jj-kit for, bumps the pins and updates `actions.lock`; a bump made by hand
    still reruns `gh actions-lock`.
    - Renovate never updates `🔒 Actions lockfile`'s
      `github/gh-actions-lock@verify/v<x>` pin, so it's bumped by hand whenever
      the runner's `gh-actions-lock` version moves, kept at the same release.
    - A bump in an `actions/*/action.yml` ships that action, so it needs a
      changeset, which a post-upgrade task writes on a Renovate PR (see
      [How a shipping Renovate PR gets its changeset](renovate-changeset.md)).

## Why

- A consumer's SHA pin of a kit action then freezes every action step it runs,
  so a new upstream step reaches a consumer only through a kit release they
  take.
  - The tools those steps download, such as Node and pnpm, are pinned by version
    instead, and `@changesets/cli` is whatever the consumer installed.
- The tag comment keeps the version readable in review, and is what Renovate
  reads to find the next release.
- In jj-kit's own workflows the lockfile pins the same commits, the actions' own
  steps included, and the runner enforces it, so `uses:` can read as a plain
  version.

## Consequences

- Each pin bump in an `action.yml` changes a file that action ships, so it needs
  a changeset releasing that action, a Renovate PR's included.
- A bump in a workflow alone ships nothing: a Renovate PR passes the
  `🦋 Changeset` check with no changeset, and any other PR takes an empty one.
- Any pin change, in a workflow or an `action.yml`, regenerates the lockfile in
  the same PR, or `🔒 Actions lockfile` fails.
- A bump also updates each comment or doc that describes the current pin, but
  leaves dated statements and record sources, which name the version they were
  checked against, until their claim is re-checked.
- Sub-actions of one repo share a SHA and move together.

## Links

- [#39], which pinned them.
- [#24], which added the Renovate preset for consumers' pins of the kit's
  actions.
- [#55], which runs both checks over one set of fixtures.
- [#42], which adopted the workflow lockfile.
- [#104], which added the lockfile preset for consumers' kit bumps.
- [#112], which calls okf-tools' reusable workflows.
- [#131], which reports every kit pin the preset can't update.
- [#153], which readies jj-kit for the owner's central Renovate runner.

[^github-actions-hardening]:
    For a repo that can't adopt a workflow lockfile, the docs advise pinning an
    action to a full-length commit SHA, or to a tag only if you trust its
    creator, since a tag can be moved or deleted.

[^renovate-github-actions]:
    The manager reads a SHA-pinned action's version from a comment such as
    `# v4.0.0` and updates the SHA to the tag it names; a bare SHA pin with no
    version comment is disabled by default. When a repo has a
    `.github/workflows/actions.lock`, Renovate regenerates it with
    `gh actions-lock` whenever it updates an action, installing the extension
    itself unless `binarySource=global`; the docs mark this experimental.

[^renovate-github-actions-extract]:
    `extractWithRegex` sends a `uses:` value starting `docker://` to
    `extractDockerAction`, which reads it with the Dockerfile manager's
    `getDep`; `extractWithYAMLParser` reads `runs.image`, `container`,
    `services` and runners, and a step only through its known community actions;
    with a lockfile, only `action` and `workflow` deps are marked
    `digestManagedExternally`, its comment saying a `docker://` image is still
    Renovate's to pin.

[^renovate-docker-image]:
    `splitImageParts` skips a reference holding `$` as `contains-variable`,
    unless it's a whole `${VAR:-<image>}` default; otherwise it takes the tag
    from after the last `:` with no `/` after it, and sets `packageName` to the
    name before it, which `PackageNameMatcher` (`package-names.ts`) matches. The
    lookup (`lookup/index.ts`) gives an image with no valid version, no tag or
    one docker versioning's `isValid` rejects, such as `latest`, a digest update
    with that tag as its new value, and the Docker datasource's `getDigest`
    (`datasource/docker/index.ts`) looks it up as `newValue ?? 'latest'`.

[^renovate-globs]:
    Glob patterns, such as a `matchPackageNames` entry, are always matched
    case-insensitively; a regex pattern is case-sensitive unless it ends in
    `/i`.

[^renovate-github-actions-parse]:
    `parseUsesLine` matches each line, split at `\r?\n`, with
    `^(?<prefix>\s+(?:-\s+)?uses\s*:\s*)(?<remainder>.+)$`, splits the comment
    off at the first ` #`, and strips matching quotes from the value with
    `parseQuote`; `extract.ts` runs it over every line of a workflow or an
    action.

[^renovate-regex]:
    The regex manager matches per file, not per line, with RE2, so `^` and `$`
    match only the start and end of the whole file.

[^renovate-post-upgrade-tasks]:
    Post-upgrade tasks run before Renovate commits, blocked by default; with
    `executionMode: "branch"` a task runs once for the whole branch, and only
    files matching `fileFilters` are committed.

[^renovate-allowed-commands]:
    `allowedCommands` is a global-only list of regular expressions; a
    post-upgrade command runs only if one matches it, and none runs while the
    list is empty.

[^gh-actions-lock]:
    The extension's README says composite actions can't carry their own lockfile
    yet, that reusable workflows from other repos aren't locked, and that the
    tool is pre-1.0, so its format and flags may change.

[^gh-actions-lock-verify]:
    The verify action downloads the CLI release its `checksums.json` names,
    checks it against the checksum recorded there, and runs `--verify`; it needs
    a checkout first, and the default `GITHUB_TOKEN` can't read private actions
    in other repositories.

[^github-enforce-lockfiles]:
    "Require lockfile" is a protection in an Actions policy, set for an
    enterprise, an organization or a repository, and blocks targeted workflows
    that aren't onboarded.

[^github-lock-how-to]:
    The how-to says the tool narrows a partial version tag to a full one, warns
    when a branch or partial tag moves, and errors when a full tag moves; a job
    fails at a step whose action the lockfile lacks.

[^github-lockfiles-ga]:
    Workflow lockfiles became generally available on 2026-10-28, on Free, Team
    and Enterprise Cloud plans.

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
    for repos that adopt it; a reusable workflow's dependencies are covered by
    the lockfile of the repo where it's defined, not the caller's.

[^tj-actions-advisory]:
    Between March 14 and 15, 2025, version tags were retroactively pointed at a
    malicious commit that dumped secrets from the runner's memory into the logs;
    the advisory counts over 23,000 affected repos.

[#10]: https://github.com/jjloneman/jj-kit/issues/10
[#24]: https://github.com/jjloneman/jj-kit/issues/24
[#39]: https://github.com/jjloneman/jj-kit/issues/39
[#42]: https://github.com/jjloneman/jj-kit/issues/42
[#55]: https://github.com/jjloneman/jj-kit/issues/55
[#104]: https://github.com/jjloneman/jj-kit/issues/104
[#112]: https://github.com/jjloneman/jj-kit/issues/112
[#122]: https://github.com/jjloneman/jj-kit/issues/122
[#131]: https://github.com/jjloneman/jj-kit/issues/131
[#142]: https://github.com/jjloneman/jj-kit/issues/142
[#143]: https://github.com/jjloneman/jj-kit/issues/143
[#152]: https://github.com/jjloneman/jj-kit/issues/152
[#153]: https://github.com/jjloneman/jj-kit/issues/153
[#162]: https://github.com/jjloneman/jj-kit/issues/162
[#171]: https://github.com/jjloneman/jj-kit/issues/171
[#179]: https://github.com/jjloneman/jj-kit/issues/179
[#212]: https://github.com/jjloneman/jj-kit/issues/212
[#265]: https://github.com/jjloneman/jj-kit/pull/265
