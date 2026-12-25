---
type: Decision
title: "Why a command reports what a repo uses from the kit"
description:
  "`jj-kit-doctor` is a read-only command a repo runs on itself, which lists
  every kit piece as in use, outdated, missing, skipped or not applicable with
  its next step; it reads the latest versions from jj-kit's git tags at run
  time, takes a `--private` flag, and exits 0 whatever it finds, unless
  `--check` is passed, which exits 1 when a piece is missing and the repo's
  `jj-kit.skip` list doesn't leave it out with a reason."
tags:
  - actions
  - ci
  - consumers
  - drift
  - git-tags
  - jj-kit-doctor
  - packages
  - pinning
  - renovate
  - reusable-workflows
status: stable
generated: { by: "claude-code/claude-fable-5-2", at: "2026-12-25T06:35:05Z" }
verified:
  - { by: "human:jjloneman", at: "2026-12-15T20:01:01Z" }
  - { by: "human:jjloneman", at: "2026-12-25T07:14:32Z" }
---

# Why a command reports what a repo uses from the kit

- [Consuming the kit](../references/consuming.md) has every piece's setup, but
  it can't know the repo in front of the reader: what it already uses, what's
  out of date and what it could still take.
- The owner wants any agent, in any repo, to see what the kit offers and adopt
  it easily ([#233]).

## Decision

- **As of 2026-12-15,** as [#233] built it.
- **`@jjloneman/jj-kit-doctor` ships one command, `jj-kit-doctor`**, which reads
  the repo it runs in and lists each package, action and reusable workflow with
  its state, its next step and a link to its setup.
  - **Rejected: setup instructions copied into each repo's AGENTS.md,** which
    drift in every repo and use up its size budget.
  - **Rejected: a skill or an `llms.txt` holding every piece's setup,** a second
    copy of the setup guide that can't see what the repo already has.
  - **Rejected: only a shorter setup guide,** which still can't say what's
    missing.
- **It only reports, and changes no file.**
  - **Rejected: making the changes too,** since each piece replaces hand-written
    config that differs per repo, so a wrong edit costs more than the typing it
    saves.
- **The latest versions come from jj-kit's git tags at run time**, through one
  `git ls-remote --tags`, with git's config, prompts and logins off.
  - **Rejected: a list built into each release,** which works offline, but every
    release of any piece would have to release this package too, and an
    installed copy would still show the list of the day it was installed.
  - **Rejected: npm and the GitHub API,** nine requests or more for the same
    versions, with 60 unauthenticated GitHub API calls an hour.
  - **Rejected: no versions,** since "outdated" is one of the states asked for.
- **A `--private` flag says the repo is private**, which marks the two
  public-only pieces as not applicable; without it they're marked "public repos
  only".
  - **Rejected: asking `gh`,** which needs a login and so fails in most CI.
  - **Rejected: asking GitHub with no login,** which gives the same error for a
    private repo as for one that doesn't exist.
- **Without `--check` it exits 0 whatever it finds**, and 2 only for a bad
  argument, a repo it can't report on or a crash.
  - **Rejected on 2026-12-15, then adopted on 2026-12-25: a `--check` that exits
    1,** which needed a way to record the pieces a repo leaves out on purpose; 1
    stayed free for it, and [#283] added both.
- **As of 2026-12-25, `--check` exits 1 when a piece that applies is missing**
  ([#283]), for a repo's own `check` script and CI, since a report nobody runs
  lets a repo that never took a piece, or never heard of a new one, stay green.
  - **Rejected: failing the plain command,** since
    `pnpm dlx @jjloneman/jj-kit-doctor` is how a repo first looks at the kit,
    and a first look shouldn't fail.
  - **Rejected: a second command or bin,** since the report and the check read
    the same facts.
  - **Rejected: checking how well a piece is set up too,** such as whether
    `check` runs lint, typecheck and coverage, or whether a rule is turned off
    without a comment: script shapes differ per repo, so the test would guess,
    and the second is a lint rule's job. Each needs its own design.
- **Only a missing piece fails, never an outdated one.**
  - **Rejected: failing on outdated,** which would fail every repo's check the
    moment any piece releases, until its bump merges, and would need the
    network; Renovate already opens the bump.
  - **Rejected: failing on outdated behind a second flag,** more to document and
    test for the same job; it can be added later as a flag of its own, though
    not as `--check=outdated`, which `parseArgs` refuses beside a bare `--check`
    (checked by a run on Node 26).
  - **Rejected: failing on a file it can't read,** since some are read only for
    the "may replace" hint and the search for `action.yml` reaches test
    fixtures; an unread file can only make a piece look missing, never present.
- **`--check` looks up no versions**, so it reads only the repo's files, and the
  same commit always gives the same result, offline and in a sandbox.
  - **Rejected: looking them up without letting them change the exit code,**
    which would put the exact version and pin in a failing piece's next step,
    but adds a network call to every `pnpm check`, and up to 10 seconds when the
    network hangs.
- **A repo lists what it leaves out in its root `package.json`'s
  `jj-kit.skip`**, each piece by the name the report prints, with a reason; a
  skipped piece passes and gets a fifth state, `skipped`, in both modes.
  - **Rejected: a file of its own, such as `.jj-kit.json`,** which would also
    work in a repo with no `package.json`; the kit already keeps its per-repo
    settings under that key, and such a repo can be missing only `scorecard` and
    the four Changesets actions.
  - **Rejected: a `--skip` flag,** which has nowhere to put the reason a
    reviewer reads.
  - **Rejected: a list with no reasons,** since the reason is what makes a skip
    a recorded choice.
  - **Rejected: short keys, such as `"tsconfig"`, or both spellings,** a second
    name for each package that appears nowhere else, and two spellings to test;
    a short key fails with a message naming the full one.
  - **Rejected: reading a workspace member's list,** since a piece is set up
    once for the repo; a member's list fails the check instead of being ignored.
- **A skip that doesn't apply fails too**: one with no reason, one of a piece
  the repo uses, one of a piece that's already not applicable, and one naming no
  piece this version knows.
  - **Rejected: allowing a skip of a piece that's already not applicable,**
    since once the repo gains what the piece needs, the old skip would keep
    hiding it with a reason that's no longer true.
  - So a private repo passes `--private` for the two public-only pieces, and
    never skips them.
- **A crash exits 2**, caught in the bin, since Node exits 1 for an uncaught
  error (checked by a run on Node 26), the code a failed check now uses.
- **One table in its source, `pieces.ts`, holds every piece**, and a test fails
  when a folder in `packages/`, `actions/` or `workflows/` has no row.
- **Workflows are read with the `yaml` package**, its one runtime dependency.
  - **Rejected: a regex over the lines,** which would count a `uses:` inside a
    comment or a `run:` script.

## Why

- A missing piece may be a choice, so the plain command informs the reader and
  never fails a build; under `--check` the choice is written down, with its
  reason, where a reviewer sees it.
- A repo runs `--check` from a pinned dev dependency, so a new piece fails only
  the Renovate PR that bumps the doctor there, never `main`; through `pnpm dlx`
  it would fail every repo the day the piece ships.
- Every package, action and workflow already gets a `<name>@<version>` tag, so
  one call covers them all, and each tag's commit gives an action's whole pin.
- The person or agent running it knows whether the repo is public.

## Consequences

- A new piece reaches the report only with a new version of this package, so the
  first line says when one is out.
- A new piece fails the check in every repo that runs it, on its doctor bump,
  until the repo sets the piece up or skips it.
- Under `--check` the report can differ from the plain one on pieces the repo
  has: with no versions, an outdated piece reads as in use, unless it's
  installed under its old name, which needs no version to tell. What fails is
  the same either way, which a test holds.
- A repo with no `package.json` has no skip list, and can't hold a dev
  dependency, so it runs the check through `pnpm dlx` and passes once it uses
  each piece that applies.
- `"skipped"` and `failures` are new to a reader of `--json`.
- It can't see the kit's Renovate presets, which may live in another repo's
  config, so a note points at their setup.
- A heading renamed in the setup guide breaks the link an older version prints,
  which still opens the page; a test holds the current links to real headings.
- **It reads a pin as the kit's Renovate preset does**, and tests hold its
  patterns equal to the preset's and its answers to `jj-kit/pinned-uses`'.
  - It and the rule differ in two places: the rule refuses words after a pin's
    version, and a prerelease, which the preset, and so this command, accepts.
- **A repo with no `package.json` is offered no package**, only the actions and
  workflows that fit it.
  - **Rejected: offering them with a note that the repo needs a `package.json`
    first,** which still nudges a repo that isn't Node into becoming one.

## Links

- [#233], which adds the command.
- [#234], the roadmap.
- [#283], which adds `--check` and the skip list.

[#233]: https://github.com/jjloneman/jj-kit/issues/233
[#234]: https://github.com/jjloneman/jj-kit/issues/234
[#283]: https://github.com/jjloneman/jj-kit/issues/283
