---
type: Decision
title: "How the shared Vitest config gates coverage"
description:
  "`jj-kit-vitest-config` exports `createConfig(options)`, which gates coverage
  at 100% over globs each repo must name, takes a reason for each file left out,
  and fails when a glob matches nothing or a run measured no file, both of which
  Vitest's own threshold passes; anything else goes through Vitest's
  `mergeConfig`."
tags:
  - ci
  - consumers
  - dogfooding
  - drift
  - jj-kit-vitest-config
  - monorepo
  - packages
  - peer-dependencies
  - pinning
  - testing
status: stable
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-25T10:19:25Z" }
verified: { by: "human:jjloneman", at: "2026-12-25T10:57:33Z" }
---

# How the shared Vitest config gates coverage

- The owner's repos gate coverage at 100%, but each wrote its own
  `vitest.config.ts`, and one that left the threshold out passed every check: 3
  of the 12 other repos with a Vitest config had none, as of 2026-12-25.
- The threshold alone has a hole: a coverage `include` that matches no file
  reports `Unknown% (0/0)` and exits 0 with `thresholds: { 100: true }` on, as
  run on Vitest 4.1.11, 5.0.4, 5.0.5, 5.1.0 and 5.1.2.

## Decision

- **As of 2026-12-25 ([#280]).**
- **The gate ships as `@jjloneman/jj-kit-vitest-config`**, whose `createConfig`
  a repo calls in its `vitest.config.ts`.
  - **Rejected: a section in [Consuming the kit](../references/consuming.md).**
    Nothing to release, but it can't close the hole, copies of it drift, and
    `jj-kit-doctor` can't report it missing.
  - **Rejected: a config object to spread**, as the Prettier config is: the
    globs differ in every repo, and an object can't check them.
- **`root`, `sources` and either `tests` or `projects` are required**, with no
  default.
  - **Rejected: `src/**/*.ts` as the default for `sources`.** 7 of the 12 repos
    measure something else or more, and one with code outside `src/` would lose
    it from the report without a word.
  - `root` is required since Vitest started from a subfolder otherwise finds no
    tests.
- **`exclude` maps each file or glob to its reason**, as `jj-kit.skip` does for
  `jj-kit-doctor`, since the reason is what makes the choice reviewable.
  - **Rejected: a plain list with the reason in a comment**, since nothing
    checks that the comment is there.
- **Two checks close the hole, since neither sees what the other does:**
  - **When the config loads**, it throws if a `sources` glob is outside `root`
    or matches no file to measure, or an `exclude` entry has a blank reason,
    matches nothing or would leave out only untested files, such as a folder
    without `/**`.
  - **After a run with coverage**, a reporter the config adds fails one that
    measured no file, such as `--project <name>` where the projects have their
    own roots.
  - **Rejected: the reporter alone**, which misses one wrong glob among several
    and runs only with `--coverage`; and **the config check alone**, which
    misses `--project`.
  - **Rejected: Vitest's `configureVitest` plugin hook for both**, since Vitest
    never calls the root's when no project extends the root, which is jj-kit's
    own case, as run on 5.0.4 and 5.1.2.
- **The config check matches with `tinyglobby`, then `picomatch`**, as Vitest's
  coverage does, with the same options: the first finds the files, and the
  second must match each one's path from the root.
  - Both are runtime dependencies at Vitest's own ranges, AGENTS.md's exception
    to exact pins, so a consumer installs one copy; a test compares the ranges.
  - **Rejected: `tinyglobby` alone**, which passed globs Vitest measures nothing
    for, such as `../shared/*.ts`, an absolute path or `src/**/`.
  - **Rejected: refusing those shapes by name**, with no second dependency,
    since any shape nobody thought of would still pass.
  - **Rejected: Node's `globSync`**, which gave another answer for 15 of 32
    patterns, such as `src/(group)/*.ts`.
  - A test runs a set of globs through both the check and the real Vitest. One
    differs: for `src/[!a].ts`, which matches no file there, Vitest still
    measured the tested `src/a.ts`, and the check refuses it, the safe side.
- **Coverage stays off for a plain `vitest run`.**
  - **Rejected: `coverage.enabled: true`**, since a run of one test file would
    fail for every file it doesn't touch; the docs tell a repo to run
    `vitest run --coverage` in CI instead.
- **Every other setting goes through Vitest's `mergeConfig`.**
  - **Rejected: options for timeouts, setup files and the like**, which would
    only repeat Vitest's.
- **Peers are `vitest` and `@vitest/coverage-v8` at `^5.0.4`**, the lowest 5.x
  the gate was run on.
  - **Rejected: including Vitest 4**, which 2 of the 12 repos were on, since
    jj-kit's CI runs only 5, so no test would back the claim.
- **jj-kit's root config calls it from source** by relative path, and turns each
  package and action folder into an inline project with its own test globs.
  - A project given as a folder doesn't inherit the root's test globs, so a
    stray `*.test.ts` in a fixture would run.
  - **Rejected: an option that builds projects from package globs**, since
    jj-kit is the owner's only workspace, as of 2026-12-25.

## Why

- A gate that passes while measuring nothing looks the same as one that works,
  so the config has to fail on it, and a tested package is where that check can
  live once.

## Consequences

- `mergeConfig` can still lower a threshold or change what's measured, which
  nothing checks; it's a line in a diff, not something forgotten.
- The gate is a run over the whole repo with neither `--project` nor
  `--coverage.reporter`, which the README says and nothing checks:
  - `--project <name>` measures the globs from that project's own root, so it
    can pass on that project's files alone;
  - `--coverage.reporter` replaces the reporters, so nothing then fails a run
    that measured no file.
- With `projects`, only files with Vitest's default test names are taken out of
  coverage; any other, such as a type test, goes in `exclude`.
- A repo with no source file yet can't use the config until it has one.
- When Renovate bumps Vitest and its `picomatch` or `tinyglobby` range moved,
  the test fails until this package's range is raised by hand (see
  [How jj-kit's own Renovate config is shaped](renovate-config.md)).

## Links

- [#280], which adds the package.

[#280]: https://github.com/jjloneman/jj-kit/issues/280
