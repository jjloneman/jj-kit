---
type: Reference
title: "Architecture"
description:
  "How jj-kit is laid out, which packages, actions and reusable workflows it
  ships and what each depends on, and how a changeset becomes an npm release and
  a git tag."
tags:
  - actions
  - changesets
  - ci
  - layout
  - npm
  - packages
  - releases
  - reusable-workflows
  - version-pr
  - workspace
status: stable
generated: { by: "claude-code/claude-opus-5-6", at: "2027-01-01T18:28:29Z" }
verified:
  - { by: "human:jjloneman", at: "2026-12-15T20:01:01Z" }
  - { by: "human:jjloneman", at: "2026-12-16T16:16:00Z" }
  - { by: "human:jjloneman", at: "2026-12-17T06:06:44Z" }
  - { by: "human:jjloneman", at: "2026-12-20T00:48:19Z" }
  - { by: "human:jjloneman", at: "2026-12-24T22:37:38Z" }
  - { by: "human:jjloneman", at: "2026-12-25T08:08:06Z" }
  - { by: "human:jjloneman", at: "2026-12-25T09:28:55Z" }
  - { by: "human:jjloneman", at: "2026-12-25T10:57:33Z" }
  - { by: "human:jjloneman", at: "2026-12-27T08:42:16Z" }
  - { by: "human:jjloneman", at: "2026-12-27T15:26:24Z" }
  - { by: "human:jjloneman", at: "2026-12-27T16:26:39Z" }
  - { by: "human:jjloneman", at: "2026-12-28T01:36:33Z" }
  - { by: "human:jjloneman", at: "2026-12-30T20:24:14Z" }
  - { by: "human:jjloneman", at: "2026-12-31T13:36:10Z" }
  - { by: "human:jjloneman", at: "2027-01-02T04:01:38Z" }
---

# Architecture

- **As of 2026-11-28.** The workspace, CI and release pipeline are in place;
  `jj-kit-changesets-changelog` ([#4]) is the first package built, then
  `jj-kit-tsconfig` ([#8]), `jj-kit-prettier-config` ([#7]) and
  `jj-kit-eslint-plugin` ([#9]) and `jj-kit-eslint-config` ([#10]), and
  `require-changeset` and `version-or-release` ([#5]), then `setup` ([#6]), the
  first actions, with `pack-release` ([#23]) splitting the release into an
  unprivileged build and a privileged publish; `jj-kit-git-hooks` ([#11]) is
  built too.
- **As of 2026-12-13,** `jj-kit-agents-size` ([#170]) and `jj-kit-readme-badges`
  ([#160]) are built too.
- **As of 2026-12-15,** `jj-kit-doctor` ([#233]) is built too.
- **As of 2026-12-25,** `jj-kit-vitest-config` ([#280]) is built too.
- **As of 2026-12-25,** `jj-kit-zsh-lint` ([#293]) is built too.
- **As of 2026-12-27,** the `pr-title` action ([#279]) is built too.
- **As of 2026-12-31,** `jj-kit-agents-conventions` ([#281]) is built too.
- **As of 2027-01-01,** `create-jj-kit` ([#282]) is built too.
- Each package and action issue updates this page in the same PR.
- Why it's built this way is in the [decisions bundle](../decisions/index.md).

## Layout

- `packages/<name>/`: one npm package each, `@jjloneman/jj-kit-<name>`, but for
  `packages/create/`, which is `@jjloneman/create-jj-kit`, with its own
  `package.json`, `tsconfig.json` and `CHANGELOG.md`, and a `tsdown.config.ts`
  unless it ships JSON only, as `jj-kit-tsconfig` does.
  - `jj-kit-zsh-lint` is zsh alone, so it has neither config: its command is in
    `bin/`, the files that loads in `lib/`, and its tests in `test/`.
- `actions/<name>/`: one composite GitHub Action each, referenced as
  `jjloneman/jj-kit/actions/<name>`.
  - Each has a private `package.json` in the workspace, so Changesets versions,
    changelogs and tags it (see
    [How the actions are versioned](../decisions/action-versions.md)).
  - An action with logic of its own keeps it as zero-dependency TypeScript in
    its `src/`, which Node runs unbuilt under type stripping, tested like a
    package's.
  - `setup` and `version-or-release` have none: their `action.yml` runs other
    actions, `pnpm install` and `gh`.
  - `actions/lib/` holds the code `owner-approval`, `pack-release`, `pr-title`
    and `require-changeset` share, imported by relative path; it's a private
    package, but not an action.
  - `pr-title` also imports the commit message checker from
    `packages/git-hooks/src/`.
- `workflows/<name>/`: one private, code-less package per reusable workflow,
  which versions, changelogs and tags `.github/workflows/<name>.yml` as
  `<name>@<version>`, claiming the file in its manifest's `jj-kit.ships`, since
  GitHub reads a reusable workflow only from `.github/workflows/`.
- `renovate/actions.json`: the Renovate preset that updates consumers' action
  pins, read from `main` with no version of its own.
- `renovate/actions-lockfile.json`: an opt-in preset, read the same way, that
  regenerates a consumer's workflow lockfile after a kit pin bump.
- `renovate/agents-conventions.json`: an opt-in preset, read the same way, that
  rewrites the shared conventions in a consumer's `AGENTS.md` after a bump of
  `jj-kit-agents-conventions`.
- `docs/decisions/` and `docs/references/`: the two OKF bundles.
- `.changeset/`: pending changesets and the Changesets config.
- `.github/`: `workflows/ci.yml`, `workflows/owner-approval.yml`,
  `workflows/pr-title.yml`, `workflows/release.yml`, `workflows/scorecard.yml`,
  the reusable workflow, `workflows/scorecard-caller.yml`, jj-kit's caller of
  it, the three `workflows/okf-*-caller.yml` files, which call okf-tools'
  reusable workflows, and the ruleset protecting `main`.
- Root configs:
  - ESLint, a `createConfig` call on `jj-kit-eslint-config`, which loads it and
    `jj-kit-eslint-plugin` from source through their workspace `exports`;
  - Prettier, which re-exports `jj-kit-prettier-config`'s source;
  - TypeScript, whose root `tsconfig.json`, like every package's and action's,
    extends `jj-kit-tsconfig`'s `lib.json` and `node.json`;
  - Vitest, a `createConfig` call on `jj-kit-vitest-config`'s source, which runs
    every package's and action's tests as one workspace, with the 100% coverage
    gate;
  - okf-tools, whose `okf.config.json` names the two bundles and their rules;
  - Renovate, whose `renovate.json5` holds what jj-kit needs beyond the owner's
    central Renovate runner's shared defaults.

## Packages

| Package                       | What it ships                                                                         | Issue         |
| ----------------------------- | ------------------------------------------------------------------------------------- | ------------- |
| `create-jj-kit`               | The `pnpm create @jjloneman/jj-kit` command, which starts a repo with the whole kit   | [#282]        |
| `jj-kit-agents-conventions`   | The `jj-kit-agents-conventions` command, which writes the shared rules into AGENTS.md | [#281]        |
| `jj-kit-agents-size`          | The `jj-kit-agents-size` command, which fails AGENTS.md at its byte budget            | [#170]        |
| `jj-kit-changesets-changelog` | A Changesets changelog formatter with each commit's gitmoji and scope                 | [#4]          |
| `jj-kit-doctor`               | The `jj-kit-doctor` command, which reports what a repo uses from the kit              | [#233]        |
| `jj-kit-eslint-config`        | A typed `createConfig(options)` for flat-config ESLint                                | [#10]         |
| `jj-kit-eslint-plugin`        | The kit's own ESLint rules, such as `jj-kit/no-dotted-jsdoc-param`                    | [#9]          |
| `jj-kit-git-hooks`            | The `jj-kit-commit-msg`, `jj-kit-pre-commit` and `jj-kit-pre-push` commands           | [#11], [#279] |
| `jj-kit-prettier-config`      | A base Prettier config, and a variant for zsh scripts                                 | [#7]          |
| `jj-kit-readme-badges`        | The `jj-kit-readme-badges` command, which writes each README's badge row              | [#160]        |
| `jj-kit-tsconfig`             | `base.json`, `node.json`, `bundler.json` and `lib.json`, by how code runs             | [#8]          |
| `jj-kit-vitest-config`        | A typed `createConfig(options)` for Vitest, with the 100% coverage gate               | [#280]        |
| `jj-kit-zsh-lint`             | The `jj-kit-zsh-lint` command, which checks a repo's zsh on macOS                     | [#293]        |

- Every package is ESM-only, declares `engines.node: ">=26"`, and builds into
  `dist/` with tsdown, except `jj-kit-tsconfig`, which ships JSON only, and
  `jj-kit-zsh-lint`, which ships zsh and runs no Node.
- Tools a package configures, such as ESLint, Prettier and TypeScript, are peer
  dependencies, so the consumer picks the version within the range.

### Dependency graph

```mermaid
graph LR
  eslint-config["jj-kit-eslint-config"] -->|"workspace:*"| eslint-plugin["jj-kit-eslint-plugin"]
```

- `jj-kit-eslint-config` depends on `jj-kit-eslint-plugin` as `workspace:*`,
  published as an exact version.
  - It registers the plugin as `jj-kit` for every file, extends its
    `recommended` for TypeScript, turns `jj-kit/no-blank-line-in-import-group`
    on for TypeScript beside `perfectionist/sort-imports` ([#59]), turns
    `jj-kit/multi-key-item-spacing` on for every YAML file,
    `jj-kit/emoji-job-step-names` and `jj-kit/pinned-uses` for GitHub's YAML,
    and `jj-kit/table-test-description` ([#275]) and
    `jj-kit/test-phase-comments` ([#274]) for the files its `vitest` option
    names.
  - In the workspace, both packages' `exports` name their `src/`, and
    `publishConfig` swaps in `dist/` when pnpm packs them, so jj-kit lints with
    the source under review and no build.
- No other package depends on another kit package.

## Actions

| Action               | What it does                                                                                                                                     | Issue        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ |
| `owner-approval`     | Fails the version PR until a named approver approves its head commit with a review                                                               | [#147]       |
| `pack-release`       | Decides whether a release run versions, publishes or does nothing, and builds and packs it without write access                                  | [#23]        |
| `pr-title`           | Fails a PR whose title doesn't follow the commit convention, by `jj-kit-commit-msg`'s rules                                                      | [#279]       |
| `require-changeset`  | Fails a PR that adds no changeset, or one whose summary opens with a hand-written label; skips the version PR and Renovate PRs that ship nothing | [#5], [#291] |
| `setup`              | Installs pnpm, Node and the frozen-lockfile dependency tree                                                                                      | [#6]         |
| `version-or-release` | Opens the rolling version PR, labeling and assigning it, or publishes what `pack-release` packed                                                 | [#5], [#23]  |

## Reusable workflows

| Workflow    | What it does                                                                                             | Issue  |
| ----------- | -------------------------------------------------------------------------------------------------------- | ------ |
| `scorecard` | Runs OpenSSF Scorecard on the caller's repo, publishes its result and uploads the SARIF to code scanning | [#162] |

## CI

- `ci.yml` runs on every PR and every push to `main`, on Node 26:
  - `🧹 Lint & format`, which also checks that the OKF callers are current;
  - `🔷 Typecheck`;
  - `🧪 Tests`, with a 100% coverage gate over `actions/*/src` and
    `packages/*/src`, then `check-versions.test.sh` and `zsh-changes.test.sh`
    over fabricated input;
  - `📦 Package`, which builds each package and checks it with publint and attw;
  - `🚀 Release install`, which installs only the root's `dependencies`, as the
    release job does, and runs `changeset version` on a fabricated changeset;
  - `🔒 Actions lockfile`, which runs GitHub's verify action over
    `.github/workflows/actions.lock`;
  - `🦋 Changeset`, on PRs only, through `$/actions/require-changeset`;
  - `🔖 Versions`, on PRs only, which fails a PR other than the version PR that
    changes what a workspace package publishes or tags on merge, through
    `.github/scripts/check-versions.sh` (see
    [Why a PR can't change a published version](../decisions/version-change-check.md));
  - `🔍 Zsh changes`, which says whether anything that can affect `🐚 Zsh`
    changed, through `.github/scripts/zsh-changes.sh`;
  - `🐚 Zsh`, on macOS, which runs `jj-kit-zsh-lint`'s own tests, a lint of
    itself included, and is skipped when `🔍 Zsh changes` finds nothing (see
    [Why the zsh linter ships as a zsh package](../decisions/zsh-lint-package.md)).
- Three callers `okf init` writes run okf-tools' reusable workflows, by SHA (see
  [Why decisions and references are two OKF bundles](../decisions/okf-bundles.md)):
  - `okf-check-caller.yml`, on every PR and every push to `main`, runs
    `okf check --strict` over the two bundles as
    `📚 OKF records / 🩺 OKF check`, and on a PR keeps the sign-off comment and
    the `⏳ OKF drafts` status;
  - `okf-sign-off-caller.yml`, on a comment or by hand, signs drafts off for the
    owner, or leaves them as drafts;
  - `okf-dashboard-caller.yml`, on every push to `main`, on an issue's edit or
    by hand, keeps the issue listing the records on `main` that need verifying.
- `owner-approval.yml` runs on every PR and every review: its one job,
  `🔏 Owner approval`, installs Node 26 and runs `$/actions/owner-approval`,
  which fails the version PR until the owner approves its head commit; it skips
  every other PR (see
  [Why the version PR waits for the owner's approval](../decisions/version-pr-owner-approval.md)).
- `pr-title.yml` runs on every PR, push to one and edit of its title: its one
  job, `🏷️ PR title`, checks out `package.json`, installs Node 26 and runs
  `$/actions/pr-title` (see
  [How commit messages are checked](../decisions/commit-message-check.md)).
- `release.yml` runs on every push to `main`, in two jobs:
  - `📦 Plan and pack`, with `contents: read` alone, runs
    `$/actions/pack-release`;
  - `🦋 Version PR or publish`, with the write permissions, runs
    `$/actions/version-or-release` while there's something to do (see
    [Why the release builds without write access](../decisions/unprivileged-release-build.md)).
- `scorecard-caller.yml` runs on every push to `main` and weekly, and calls the
  reusable `scorecard.yml` by `./`, the file every consumer calls by SHA: its
  one job, `🛡️ Scorecard`, runs OpenSSF Scorecard, uploads its findings to the
  Security tab and publishes its score for the root README's badge.
- CodeQL runs through GitHub's default setup, a repository setting with no
  workflow file, on PRs, pushes to `main` and weekly (see
  [How jj-kit scans its own security](../decisions/security-scanning.md)).
- Every job that runs a pnpm script installs through `$/actions/setup` first.
  - `ci.yml`'s jobs cache the pnpm store; both `release.yml` jobs pass
    `cache: false`, so no store a CI job saved reaches the build that's
    published or the job that can push and publish.
  - The release job also passes `install: root`, so it installs only the root's
    `dependencies`, the Changesets CLI, and none of the dev tools.
- jj-kit uses its own actions by `$/` path, which the runner reads from the
  running commit, so a PR's CI runs them as the PR changes them.
- The workflows' third-party actions are exact tags that
  `.github/workflows/actions.lock` pins, and the actions' own are SHA pins (see
  [How the actions' own dependencies are pinned](../decisions/action-pins.md)).
- Every `ci.yml`, `owner-approval.yml` and `pr-title.yml` job is a required
  check on `main`, through `.github/rulesets/main.json`, and so are
  `📚 OKF records / 🩺 OKF check` and `⏳ OKF drafts`; `release.yml`'s,
  `scorecard-caller.yml`'s and `okf-dashboard-caller.yml`'s never run on a PR,
  so they aren't, and CodeQL's check isn't either (see
  [How jj-kit scans its own security](../decisions/security-scanning.md)).

## Release flow

```mermaid
graph TD
  pr["PR adds a changeset"] --> merge["Squash-merge to main"]
  merge --> plan["release.yml's plan job, read-only"]
  plan -->|"changesets pending"| versionpr["Rolling version PR"]
  versionpr -->|"approve its CI and the PR, squash-merge"| pack["plan job builds and packs"]
  pack --> publish["release job publishes the pack"]
  publish --> npm["npm, with provenance"]
  publish --> tag["git tag name@version"]
```

1. **A PR adds a changeset**, naming each package it bumps, or an empty one when
   it ships nothing; CI's `🦋 Changeset` job fails it otherwise.
2. **On each push to `main`**, `release.yml`, through `pack-release` and
   `version-or-release`, keeps a rolling `chore(release): 🚀 version packages`
   PR open while non-empty changesets are pending, labeled `🚀 release` and
   assigned to `jjloneman`.
3. **The version PR's CI runs wait for approval**, since `GITHUB_TOKEN` opened
   it, and `🔏 Owner approval` fails until the owner approves the PR's head
   commit with a review; the owner approves both, then squash-merges it.
4. **That merge bumps each package's version and writes its `CHANGELOG.md`.**
   - Each line comes from `jj-kit-changesets-changelog`, which jj-kit loads from
     its source under Node's type stripping, so versioning needs no build.
5. **The run on the merge builds and packs in the read-only job**, with
   `pnpm build` and `changesets/action/pack`; the release job then publishes
   every version npm doesn't have yet through npm trusted publishing, with
   signed provenance, and tags each package and action as `<name>@<version>`.

- A package's first version is published by hand, with `--provenance=false`,
  before trusted publishing can be set up for it.
- Empty changesets never release; a run with only empty ones pending opens no
  version PR, and instead publishes anything npm doesn't have yet (see
  [Why empty changesets don't block a publish](../decisions/publish-past-empty-changesets.md)).

[#4]: https://github.com/jjloneman/jj-kit/issues/4
[#5]: https://github.com/jjloneman/jj-kit/issues/5
[#6]: https://github.com/jjloneman/jj-kit/issues/6
[#7]: https://github.com/jjloneman/jj-kit/issues/7
[#8]: https://github.com/jjloneman/jj-kit/issues/8
[#9]: https://github.com/jjloneman/jj-kit/issues/9
[#10]: https://github.com/jjloneman/jj-kit/issues/10
[#11]: https://github.com/jjloneman/jj-kit/issues/11
[#23]: https://github.com/jjloneman/jj-kit/issues/23
[#59]: https://github.com/jjloneman/jj-kit/issues/59
[#147]: https://github.com/jjloneman/jj-kit/issues/147
[#160]: https://github.com/jjloneman/jj-kit/issues/160
[#162]: https://github.com/jjloneman/jj-kit/issues/162
[#170]: https://github.com/jjloneman/jj-kit/issues/170
[#233]: https://github.com/jjloneman/jj-kit/issues/233
[#274]: https://github.com/jjloneman/jj-kit/issues/274
[#275]: https://github.com/jjloneman/jj-kit/issues/275
[#279]: https://github.com/jjloneman/jj-kit/issues/279
[#280]: https://github.com/jjloneman/jj-kit/issues/280
[#281]: https://github.com/jjloneman/jj-kit/issues/281
[#282]: https://github.com/jjloneman/jj-kit/issues/282
[#291]: https://github.com/jjloneman/jj-kit/issues/291
[#293]: https://github.com/jjloneman/jj-kit/issues/293
