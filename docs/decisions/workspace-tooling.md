---
type: Decision
title: "How the monorepo is built"
description:
  "A plain pnpm workspace with Changesets, and no monorepo framework such as Nx,
  Turborepo or Lerna; shared versions live in a pnpm catalog, packages depend on
  each other as `workspace:*`, tsdown builds them and publint plus attw check
  what they publish."
tags:
  - attw
  - build
  - catalog
  - ci
  - monorepo
  - packages
  - pnpm
  - publint
  - tsdown
  - workspace
sources:
  - id: pnpm-catalogs
    resource: https://pnpm.io/catalogs
    title: pnpm, catalogs
status: stable
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-31T11:49:13Z" }
verified:
  - { by: "human:jjloneman", at: "2026-12-14T19:57:20Z" }
  - { by: "human:jjloneman", at: "2026-12-16T16:16:00Z" }
  - { by: "human:jjloneman", at: "2026-12-17T06:06:44Z" }
  - { by: "human:jjloneman", at: "2026-12-27T08:42:16Z" }
  - { by: "human:jjloneman", at: "2026-12-27T16:26:39Z" }
  - { by: "human:jjloneman", at: "2026-12-30T20:24:14Z" }
  - { by: "human:jjloneman", at: "2026-12-31T13:36:10Z" }
---

# How the monorepo is built

- jj-kit holds several npm packages that build, test and release on their own,
  from one repo.

## Decision

- **As of 2026-11-25,** with the package names [#45] gave them on 2026-11-28,
  from `pnpm-workspace.yaml`, `package.json` and `.changeset/config.json`.
- **A plain pnpm workspace:** `packages: [packages/*]` in `pnpm-workspace.yaml`.
  - As of 2026-12-02 it also lists `actions/*`, since [#5].
  - As of 2026-12-14 it also lists `workflows/*`, the reusable workflows'
    packages, since [#162].
  - **Rejected: Nx, Turborepo and Lerna.** No thread records the owner's
    reasons; the drafter's reading is in Why below, for the owner to confirm at
    sign-off.
- **Changesets versions and publishes** each package (see
  [Independent versions](independent-versions.md)).
- **Shared dependency versions, dev and runtime alike, live in the workspace's
  `catalog`**, referenced as `catalog:`[^pnpm-catalogs], so one bump moves every
  package together.
  - As of 2026-11-25 it holds TypeScript, `@types/node`, ESLint,
    typescript-eslint and `@typescript-eslint/utils` (which move together),
    Prettier, Vitest and `@vitest/coverage-v8`, tsdown, publint and attw.
  - As of 2026-12-02 it also holds `eslint-plugin-yml`, since [#10], and
    `eslint-plugin-perfectionist`, since [#59].
  - These two and typescript-eslint are runtime dependencies of
    `jj-kit-eslint-config` and dev dependencies of `jj-kit-eslint-plugin`;
    `pnpm pack` writes each one's exact version into the published
    `package.json`.
- **Packages depend on each other as `workspace:*`**, which pnpm rewrites to the
  exact version on publish.
- **Versions are exact** (`saveExact: true`), so the lockfile is the only thing
  that moves a dependency.
- **Each package that builds code builds with its own `tsdown.config.ts`**, into
  `dist/`; a JSON-only package such as `jj-kit-tsconfig` has none, and neither
  does `jj-kit-zsh-lint`, which ships its zsh as written ([#293]).
  - As of 2026-11-25, `jj-kit-changesets-changelog` ([#4]) is the first.
- **Each package checks what it publishes** with a `lint:package` script,
  `pnpm build && publint && attw --pack --profile esm-only`, which CI's
  `📦 Package` job runs wherever it's defined.
  - A package that ships only JSON, such as `jj-kit-tsconfig`, skips attw
    ([#8]), and so does `jj-kit-zsh-lint`; with no build either, each runs
    publint alone.
- **Root scripts run across the workspace** with `pnpm -r --if-present`, and
  `pnpm check` runs lint, format, typecheck, tests with coverage,
  `check-versions.test.sh`, the package checks and `okf check`; only
  `🦋 Changeset`, `🔖 Versions`, `🚀 Release install`, `🔒 Actions lockfile`,
  `🔍 Zsh changes`, `⏳ OKF drafts` and `🧹 Lint & format`'s
  `check-action-pins.sh` are left to CI.
  - As of 2026-12-16 it also runs `pnpm okf:callers`, since [#112].
  - As of 2026-12-11 it also runs `pnpm agents:size` right after the format,
    which fails once `AGENTS.md` reaches its 24 KiB budget, since [#140].
  - As of 2026-12-25 it also runs `pnpm test:zsh`, `jj-kit-zsh-lint`'s tests,
    which it skips with a message off macOS, since [#293].
  - As of 2026-12-30 it also runs `zsh-changes.test.sh`, since [#331].
  - As of 2026-12-31 it also runs `pnpm agents:conventions` right before
    `pnpm agents:size`, which writes the shared conventions into `AGENTS.md`,
    since [#281].

## Why

- pnpm's workspace, catalog and `-r` already cover what a handful of small
  packages need: linking, shared versions and running a script in each.
- A framework would add its own config, cache and task graph to learn and keep
  up to date, for builds that take seconds.
- Changesets is pnpm-aware and handles per-package versions, changelogs and
  publishing, which is the part a workspace lacks.

## Consequences

- There's no build cache or affected-package detection; every CI run builds and
  tests every package.
- Adding a framework later stays possible, since nothing here depends on one's
  absence.

## Links

- [#2], the scaffold.
- [#3], which records this decision.

[^pnpm-catalogs]:
    A pnpm catalog defines a dependency's version once in `pnpm-workspace.yaml`,
    for packages to reference as `catalog:`.

[#2]: https://github.com/jjloneman/jj-kit/issues/2
[#3]: https://github.com/jjloneman/jj-kit/issues/3
[#4]: https://github.com/jjloneman/jj-kit/issues/4
[#5]: https://github.com/jjloneman/jj-kit/issues/5
[#8]: https://github.com/jjloneman/jj-kit/issues/8
[#10]: https://github.com/jjloneman/jj-kit/issues/10
[#45]: https://github.com/jjloneman/jj-kit/issues/45
[#59]: https://github.com/jjloneman/jj-kit/issues/59
[#112]: https://github.com/jjloneman/jj-kit/issues/112
[#140]: https://github.com/jjloneman/jj-kit/issues/140
[#162]: https://github.com/jjloneman/jj-kit/issues/162
[#281]: https://github.com/jjloneman/jj-kit/issues/281
[#293]: https://github.com/jjloneman/jj-kit/issues/293
[#331]: https://github.com/jjloneman/jj-kit/issues/331
