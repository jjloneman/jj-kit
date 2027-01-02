---
type: Decision
title: "Why a kit of packages and actions"
description:
  "Shared tooling ships as published `@jjloneman/jj-kit-*` npm packages plus
  composite GitHub Actions that each repo depends on and pins; not a template
  repo, whose copies drift, or a central runner, which leaves repos unable to
  run their own checks."
tags:
  - actions
  - ci
  - consumers
  - dogfooding
  - drift
  - packages
  - renovate
status: stable
generated: { by: "claude-code/claude-opus-5-6", at: "2027-01-01T18:54:54Z" }
verified:
  - { by: "human:jjloneman", at: "2026-12-01T00:04:14Z" }
  - { by: "human:jjloneman", at: "2027-01-02T04:01:38Z" }
---

# Why a kit of packages and actions

- Each of the owner's repos copied the same ESLint, Prettier, TypeScript, git
  hook, changelog and CI setup, and the copies drifted ([#1]).
  - One local ESLint rule existed in 4 versions across 5 repos ([#1], [#9]).
  - The pre-commit hook was a shell script of about 90 lines, copied into 7
    repos in 2 versions ([#11]).
  - Some repos' changeset checks skipped the version PR but not Renovate
    branches, and some had no check at all ([#5]).

## Decision

- **As of 2026-11-25,** with the package names [#45] gave them on 2026-11-28.
- **Configs and scripts ship as npm packages** under `@jjloneman/jj-kit-*`,
  which each repo installs as exact-pinned dev dependencies.
  - A workspace whose release job installs only the root's `dependencies`,
    through `setup`'s `install: root`, puts `jj-kit-changesets-changelog` there
    instead, since that job loads it ([#31]).
  - **Rejected: a template repo.** Its copies drift the day they're made, which
    is the problem the kit exists to solve.
    - As of 2027-01-01, a command does start new repos ([#282]), which isn't the
      same: what it writes loads the kit's packages and actions rather than
      copying them, and the repo's own check then fails when a piece goes
      missing. [How a command starts a new repo with the whole kit](create.md)
      lists the few files nothing compares afterwards.
    - The command is `@jjloneman/create-jj-kit`, the one package outside the
      `jj-kit-*` names, and no repo installs it.
  - **Rejected: a central runner that lints every repo.** Repos would stop being
    self-contained, and couldn't run their own checks locally.
- **CI steps ship as composite GitHub Actions** in `actions/<name>`, which a
  repo pins by SHA, and the kit's Renovate preset keeps those pins up to date
  ([#24]).
  - So a check such as the changeset check is one shared action rather than a
    step copied into each CI file;
    [Why every PR adds a changeset](changeset-every-pr.md) holds the rule
    itself.
- **jj-kit is its own first consumer:** each package PR replaces the copy the
  scaffold took from okf-tools with the package, in the same PR ([#1]).
- **Out of scope:** migrating the owner's other repos onto the kit, which is
  tracked elsewhere ([#1]).

## Why

- A fix lands once, in one package, and Renovate carries it to every repo as an
  ordinary dependency bump.
- Each repo still holds a complete, runnable setup, through its own lockfile and
  `node_modules`, so `pnpm check` works offline and in CI the same way.
- Shared TypeScript code is tested once, with a coverage gate, rather than
  trusted as a copy.

## Consequences

- A breaking change reaches every consumer at once through Renovate's update, so
  [each package is versioned on its own](independent-versions.md) to keep a
  break scoped to one package.
- Every kit release sits out consumers' dependency moratorium unless they
  exclude `@jjloneman/*`, and, in Renovate, the actions' `jjloneman/jj-kit` too,
  as [Consuming the kit](../references/consuming.md) shows.
- Until each package or action ships, jj-kit runs on copies from okf-tools, each
  headed with the issue that replaces it: the ESLint config and its local rule,
  the Prettier config and the git hooks.
  - `ci.yml`'s changeset job and `release.yml` now run the kit's own
    `require-changeset` and `version-or-release` actions ([#5]).
  - Every `tsconfig.json` now extends `jj-kit-tsconfig`'s bases ([#8]).

## Links

- [#1], the roadmap.
- [#3], which records this decision.
- [#24], which adds the Renovate preset for the actions' pins.
- [#31], which makes the changelog formatter a root dependency under
  `install: root`.
- [#282], which adds the command that starts a repo.

[#1]: https://github.com/jjloneman/jj-kit/issues/1
[#3]: https://github.com/jjloneman/jj-kit/issues/3
[#5]: https://github.com/jjloneman/jj-kit/issues/5
[#8]: https://github.com/jjloneman/jj-kit/issues/8
[#9]: https://github.com/jjloneman/jj-kit/issues/9
[#11]: https://github.com/jjloneman/jj-kit/issues/11
[#24]: https://github.com/jjloneman/jj-kit/issues/24
[#31]: https://github.com/jjloneman/jj-kit/issues/31
[#45]: https://github.com/jjloneman/jj-kit/issues/45
[#282]: https://github.com/jjloneman/jj-kit/issues/282
