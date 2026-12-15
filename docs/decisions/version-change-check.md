---
type: Decision
title: "Why a PR can't change a published version"
description:
  "A required `ci.yml` job, `🔖 Versions`, fails any PR but the version PR that
  changes a workspace package's version, makes a private one public, or adds one
  at a version other than `0.0.0`, comparing the PR's merge commit with the base
  tip by package name, since only the version PR may decide what publishes or
  tags on merge."
tags:
  - ci
  - git-tags
  - github-actions
  - pull-requests
  - releases
  - rulesets
  - version-pr
sources:
  - id: pull-request-event
    resource: https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#pull_request
    title: GitHub Docs, events that trigger workflows, pull_request
status: stable
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-13T03:04:05Z" }
verified: { by: "human:jjloneman", at: "2026-12-13T03:18:06Z" }
---

# Why a PR can't change a published version

- `pack-release` publishes every version `changeset publish-plan` lists that npm
  lacks, and tags every action version the tags lack, on any push to `main`.
- So an ordinary PR that changes a `version` in a workspace `package.json`
  publishes or tags on merge, with no version PR and no owner approval.
- [#146]'s `🔏 Owner approval` gates only the version PR, and `AGENTS.md`'s rule
  against a hand-run version bump was a conduct rule alone.

## Decision

- **As of 2026-12-13,** from `.github/scripts/check-versions.sh`,
  `.github/workflows/ci.yml` and `.github/rulesets/main.json`.
- **A required job, `🔖 Versions`, in `ci.yml`**, runs on `pull_request` only
  and fails the PR when it changes what a workspace package publishes or tags on
  merge.
  - The version PR skips it, by `🦋 Changeset`'s condition: this repo's
    `changeset-release/main`, opened by `github-actions[bot]`; a skipped
    required job counts as passing.
  - **Rejected: a step or job in `owner-approval.yml`.** Every review reruns
    that workflow, the very reruns it exists to keep away from other checks.
  - **Rejected: a step in `🦋 Changeset`.** It would save a required check and a
    ruleset reapply, but one red check would then mean two things, and the step
    would wait on that job's install for no use.
- **It compares the PR's merge commit with its first parent**, the base tip
  GitHub merged onto: on `pull_request`, the checkout is the merge commit on
  `refs/pull/<n>/merge`[^pull-request-event].
  - On version PR [#174], probed on 2026-12-13, that commit's first parent was
    `main`'s tip, and a `fetch-depth: 2` checkout holds both parents' trees.
  - A squash merge applies only the PR's own diff, so a version that only moved
    on `main` since the branch began never counts as the PR's change.
  - The step fails when `HEAD` has no second parent, since any other commit's
    first parent isn't the base.
  - **Rejected: the merge base over a full clone.** The same verdict on a clean
    merge, for the whole history.
  - **Rejected: `github.event.pull_request.base.sha`.** The payload's base can
    lag `main`, so versions `main` moved would show as the PR's.
- **Packages are every `package.json` under a glob in either commit's
  `pnpm-workspace.yaml`**, matched as Changesets' `@manypkg/tools` matches them,
  and read from each commit's tree, so the job needs no install.
  - `*` and `?` match within one path segment, `**` any number of folders, none
    included, and `.` the root.
  - A glob with anything but plain path characters, `*`, `**` and `?`, such as a
    negation, a brace, a bracket or a `..` segment, fails the check rather than
    matching wrong and skipping a package silently; none is used as of
    2026-12-13.
  - **Rejected: hard-coding `actions/*` and `packages/*`.** A glob added later
    would escape the check silently.
- **Each package is matched by `name`, then, on the PR's side:**
  - a name on both sides must keep its `version`, compared as JSON, so a version
    added, removed or reformatted fails;
  - a name that was private must stay private, read as JavaScript reads
    `private`, as Changesets does, or its version publishes to npm on merge;
  - a new name, a renamed package included, must be at `0.0.0`, which
    `pack-release` holds back until a version PR bumps it, or have no `version`,
    which Changesets skips;
  - a `version` that isn't a string fails, and so does a name listed twice on
    the PR's side; one already on the base is left alone, so it never blocks the
    PR that removes it;
  - a removed package, a folder renamed with its name kept, and a manifest with
    no `name` pass, since none publishes anything.
- **Private action packages count too:** their versions publish nothing, but the
  merge tags them, and consumers pin those tags.
- **It fails closed:** a manifest that isn't one JSON object, a
  `pnpm-workspace.yaml` that won't parse, or no package on either side, is an
  error; each finding is an `::error` annotation on the manifest, escaped, since
  names and versions come from the PR.
- **The logic is a bash script with `jq` and `yq`**, tested by
  `check-versions.test.sh` over fabricated repos, which `🧪 Tests` and
  `pnpm check` run.
  - **Rejected: a Vitest test in a package**, as `check-action-pins.sh`'s lives
    in `jj-kit-eslint-plugin` beside the rule it must agree with; no package
    owns this script, and a test in `pack-release` would tie a repo-only check
    to a released action.
- **Rejected: asking the registry**, failing a PR while `publish-plan` lists a
  version npm lacks. After any failed publish, every PR would fail until it was
  fixed, and the job would need an install and the network.
- **Rejected: an override label for a deliberate hand bump.** An agent holding
  the owner's token can add a label as easily as it can bump a version, so the
  override would gate nothing; a changeset can make every bump.
- **Rejected: checking at release time in `pack-release`.** By then the bump is
  on `main`, and the only fix is a revert.

## Why

- A required check fails closed, whoever runs `gh pr merge`, and the ruleset has
  no bypass actors.
- Only the version PR, which the owner approves, decides what publishes, so a
  hand bump can't slip past that approval.
- Matching by name and reading the workspace globs follow what Changesets
  releases, not where a folder sits.

## Consequences

- **A deliberate hand edit of a version**, such as a revert of a version PR,
  fails the check; the owner would release through a changeset, or edit the
  ruleset.
- **It doesn't cover publishing changes with no version change**:
  `.changeset/config.json`'s `ignore` or `privatePackages`, or a package's
  `publishConfig.registry`, could still publish or tag at an unchanged version;
  none is set to do so as of 2026-12-13.
- **"Re-run jobs" reuses the run's merge commit**, so a PR it fails for a
  version `main` has since moved needs a push or `main` merged in.
- **The check reads the PR's own copy of the script**, as every `pull_request`
  job does, so a PR can weaken it; that's for its review.
- **The skip condition now has three copies**, in `🦋 Changeset`, `🔖 Versions`
  and `require-changeset`'s `version-pr-authors`, and `🔏 Owner approval` keys
  on the same branch; each names the others.

## Links

- [#146], which gates the version PR on the owner's approval (see
  [Why the version PR waits for the owner's approval](version-pr-owner-approval.md)).
- [#148], which adds the check.
- [#174], the version PR the probe ran on.

[^pull-request-event]:
    GitHub Docs, events that trigger workflows: `GITHUB_SHA` is the last merge
    commit on `refs/pull/<n>/merge`.

[#146]: https://github.com/jjloneman/jj-kit/issues/146
[#148]: https://github.com/jjloneman/jj-kit/issues/148
[#174]: https://github.com/jjloneman/jj-kit/pull/174
