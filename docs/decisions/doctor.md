---
type: Decision
title: "Why a command reports what a repo uses from the kit"
description:
  "`jj-kit-doctor` is a read-only command a repo runs on itself, which lists
  every kit piece as in use, outdated, missing or not applicable with its next
  step; it reads the latest versions from jj-kit's git tags at run time, takes a
  `--private` flag, and exits 0 whatever it finds."
tags:
  - actions
  - agent-docs
  - consumers
  - git-tags
  - jj-kit-doctor
  - packages
  - pinning
  - renovate
  - reusable-workflows
  - testing
status: stable
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-15T19:50:29Z" }
verified: { by: "human:jjloneman", at: "2026-12-15T20:01:01Z" }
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
- **It exits 0 whatever it finds**, and 2 only for a bad argument or a repo it
  can't report on.
  - **Rejected: a `--check` that exits 1 on anything missing or outdated,**
    which would need a way to record the pieces a repo leaves out on purpose; 1
    stays free for it.
- **One table in its source, `pieces.ts`, holds every piece**, and a test fails
  when a folder in `packages/`, `actions/` or `workflows/` has no row.
- **Workflows are read with the `yaml` package**, its one runtime dependency.
  - **Rejected: a regex over the lines,** which would count a `uses:` inside a
    comment or a `run:` script.

## Why

- A missing piece may be a choice, so the command informs the reader and never
  fails a build.
- Every package, action and workflow already gets a `<name>@<version>` tag, so
  one call covers them all, and each tag's commit gives an action's whole pin.
- The person or agent running it knows whether the repo is public.

## Consequences

- A new piece reaches the report only with a new version of this package, so the
  first line says when one is out.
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

[#233]: https://github.com/jjloneman/jj-kit/issues/233
[#234]: https://github.com/jjloneman/jj-kit/issues/234
