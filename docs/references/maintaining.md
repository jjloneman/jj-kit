---
type: Reference
title: "Maintaining jj-kit"
description:
  "The procedures and details behind AGENTS.md's rules for working on jj-kit
  itself, from the layout's finer points, what enforces the code style, package
  exports, action pins, the `main` ruleset, dependencies, releases and the OKF
  records."
tags:
  - actions
  - agent-docs
  - layout
  - moratorium
  - okf-tools
  - packages
  - pinning
  - releases
  - rulesets
  - version-pr
status: stable
generated: { by: "claude-code/claude-opus-5-6", at: "2027-01-01T18:28:29Z" }
verified:
  - { by: "human:jjloneman", at: "2026-12-15T20:01:01Z" }
  - { by: "human:jjloneman", at: "2026-12-15T21:07:26Z" }
  - { by: "human:jjloneman", at: "2026-12-15T21:40:56Z" }
  - { by: "human:jjloneman", at: "2026-12-16T01:11:25Z" }
  - { by: "human:jjloneman", at: "2026-12-16T16:16:00Z" }
  - { by: "human:jjloneman", at: "2026-12-17T06:06:44Z" }
  - { by: "human:jjloneman", at: "2026-12-19T23:42:21Z" }
  - { by: "human:jjloneman", at: "2026-12-20T00:48:19Z" }
  - { by: "human:jjloneman", at: "2026-12-24T18:05:02Z" }
  - { by: "human:jjloneman", at: "2026-12-24T19:10:48Z" }
  - { by: "human:jjloneman", at: "2026-12-24T22:37:38Z" }
  - { by: "human:jjloneman", at: "2026-12-25T04:25:22Z" }
  - { by: "human:jjloneman", at: "2026-12-25T07:14:32Z" }
  - { by: "human:jjloneman", at: "2026-12-25T08:31:34Z" }
  - { by: "human:jjloneman", at: "2026-12-25T10:57:33Z" }
  - { by: "human:jjloneman", at: "2026-12-27T08:42:04Z" }
  - { by: "human:jjloneman", at: "2026-12-27T08:42:16Z" }
  - { by: "human:jjloneman", at: "2026-12-27T14:23:22Z" }
  - { by: "human:jjloneman", at: "2026-12-27T15:26:24Z" }
  - { by: "human:jjloneman", at: "2026-12-27T16:26:39Z" }
  - { by: "human:jjloneman", at: "2026-12-28T13:58:13Z" }
  - { by: "human:jjloneman", at: "2026-12-28T15:00:41Z" }
  - { by: "human:jjloneman", at: "2026-12-30T20:24:14Z" }
  - { by: "human:jjloneman", at: "2026-12-30T20:24:24Z" }
  - { by: "human:jjloneman", at: "2026-12-31T06:09:51Z" }
  - { by: "human:jjloneman", at: "2026-12-31T13:36:10Z" }
  - { by: "human:jjloneman", at: "2027-01-02T04:01:38Z" }
---

# Maintaining jj-kit

- [AGENTS.md](../../AGENTS.md) holds the rules an agent follows while editing
  jj-kit; this page holds the procedures and details behind them, so AGENTS.md
  stays under 24 KiB, since Codex stops reading AGENTS.md files at 32 KiB
  combined.
  - `pnpm agents:size` runs `jj-kit-agents-size` from its source,
    `node packages/agents-size/src/cli.ts`, which fails once AGENTS.md reaches
    24,576 bytes; `pnpm check` runs it right after `pnpm format`, and `ci.yml`'s
    `🧹 Lint & format` right after `pnpm format:check`, so it measures the file
    as Prettier wraps it.
  - It's a step of that job rather than a job of its own, since it takes no
    network or history and needs no required check added to the ruleset.
  - When it fails, keep the new rule to one line in AGENTS.md and move its
    procedure or reasoning here or into a record.
    - Keep in AGENTS.md what an agent needs before it knows to look here: the
      rule itself, each exception to it, and anything only the owner may do.
- [Architecture](architecture.md) describes each package and action; this page
  adds what it leaves out.
- Update this page in the same PR as a change to what it describes.

## The shared conventions

- **`packages/agents-conventions/src/conventions.ts` holds their text**, which
  `jj-kit-agents-conventions` writes into every consumer's `AGENTS.md`, jj-kit's
  own included (see
  [Why the shared conventions ship as a package](../decisions/agents-conventions.md)).
- **To change one:** edit it there, wrapped as Prettier would wrap it, run
  `pnpm agents:conventions`, and add a changeset.
  - A test formats the block with Prettier and fails on a line it would move,
    and another caps the block at 4,096 bytes, since each byte comes out of
    every repo's own room.
- **The bump:** a reworded rule is a patch, and a new rule or section a minor.
  - Renaming or removing one is breaking, since an `off` comment that names it
    then fails; under 0.x that's a minor whose summary says which name to
    change.
- **`pnpm check` writes the block** right before `pnpm agents:size`, and
  `ci.yml`'s `🧹 Lint & format` checks it with `pnpm agents:conventions:check`.
- **jj-kit keeps its own table of commit types** above the block, since two
  tests read it and each repo may change its types under `jj-kit.commits`.

## Layout

- **`actions/`** (see
  [How the actions are versioned](../decisions/action-versions.md)):
  - `version-or-release`'s one file of its own is `resolve-changesets-cli.sh`,
    its check that the Changesets CLI resolves, which `ci.yml` runs too.
  - `lib/` holds code the four TypeScript actions share, such as annotations,
    reading the release plan and the Node check; it isn't an action.
    - The actions import it by relative path (`../../lib/src/…`), since a
      consumer's runner has the whole repo at the pinned SHA but no
      `node_modules`.
    - `owner-approval`, `pack-release`, `pr-title` and `require-changeset` each
      depend on it as `workspace:*`, so a release of `lib` also releases all
      four; `setup` and `version-or-release` don't use it.
  - `pr-title` imports the commit message checker from `packages/git-hooks/src/`
    the same way, and depends on `jj-kit-git-hooks`, so a release of that
    package also releases it.
    - What it imports there uses only Node's built-ins; a test in `git-hooks`
      follows the imports.
  - An action with logic of its own keeps it as zero-dependency TypeScript in
    its `src/`, with its own `tsconfig.json`, which Node runs unbuilt under type
    stripping, so it keeps `.ts` import specifiers.
- **`workflows/`:** one private, code-less package per reusable workflow, whose
  folder name, `name` and file basename are one word, as `workflows/scorecard/`
  versions `.github/workflows/scorecard.yml`.
  - Its manifest claims the file in `jj-kit.ships`, so `require-changeset` maps
    a change to it to the package, and a PR that changes the file takes a
    changeset releasing it.
  - `require-changeset`'s `workflow-packages.test.ts` fails a package whose name
    isn't its folder's, whose `.yml` file is missing or has a `.yaml` twin, that
    doesn't claim the file, or that shares its name with an action or package.
- **`packages/`, how each package tests itself:**
  - `agents-conventions` writes its block into fabricated files in a temp
    folder, formats it with Prettier, and holds the Renovate preset to its
    command;
  - `agents-size` measures fabricated files in a temp folder;
  - `create` makes each kind of repo in a temp folder and runs its own
    `pnpm check`, with each of the kit's packages linked from source, each other
    one from jj-kit's own install, and GitHub stood in for in memory, so no test
    uses the network;
    - `test/install.ts` links a package only from jj-kit's own install, so a new
      tool a written repo needs is a dev dependency of the root or of `create`
      too.
    - `tool-versions.ts` must match the versions jj-kit runs, so bump the two
      together.
  - `doctor` reports on fabricated repos in a temp folder, with a fabricated tag
    list or a fake `git`, so no test uses the network;
  - `eslint-config` lints fabricated files in a temp folder with its own
    `tsconfig.json`, and formats the padding test's fixed files with the repo's
    own Prettier config;
  - `git-hooks` runs real git, okf-tools, ESLint and Prettier in scratch repos;
  - `prettier-config` formats fabricated files through a scratch folder's
    `prettier.config.ts`;
  - `readme-badges` writes rows into fabricated repos in a temp folder;
  - `tsconfig` writes fixture projects to a temp folder and runs tsc over them;
  - `vitest-config` runs the real Vitest over fabricated repos in a temp folder,
    and `agreement.test.ts` checks that its reading of a glob matches Vitest's.
  - `zsh-lint` runs its command over `test/fixtures/rules/`, one folder a rule
    with its `bad*` and `good*` trees, and over fabricated repos in a temp
    folder, in zsh test files Vitest never sees: `pnpm test:zsh` runs them, in
    `pnpm check` and in `ci.yml`'s `🐚 Zsh`, and skips off macOS.
    - A new rule needs its fixture folder and its row in the README, and a new
      setting its row, or those tests fail.
- **The tsconfig bases:**
  - `lib.json` brings `isolatedDeclarations`, which enforces the declared return
    types AGENTS.md's Code style asks for; no ESLint rule does.
  - `node.json` brings `nodenext` and `.ts` import specifiers, since Node runs
    the actions', `agents-conventions`', `agents-size`'s,
    `changesets-changelog`'s, `create`'s, `doctor`'s, `git-hooks`',
    `prettier-config`'s, `readme-badges`' and `vitest-config`'s source unbuilt,
    and the root's `.ts` configs load from source too.
- **`.github/`:**
  - `workflows/` holds `ci.yml`, `owner-approval.yml`, `pr-title.yml`,
    `release.yml`, `scorecard.yml`, the reusable workflow consumers call,
    `scorecard-caller.yml`, jj-kit's own caller of it, the three
    `okf-*-caller.yml` files `okf init` writes, which call okf-tools' workflows
    (see [Records](#records)), and `actions.lock`, the workflow lockfile
    `gh actions-lock` writes;
  - `rulesets/main.json` protects `main`;
  - `scripts/check-action-pins.sh` checks each third-party pin's SHA against its
    tag, run by `ci.yml`'s `🧹 Lint & format`;
  - `scripts/check-versions.sh` fails a PR that changes what a workspace package
    publishes or tags on merge, run by `ci.yml`'s `🔖 Versions`;
  - `scripts/check-versions.test.sh` runs it over fabricated git repos, run by
    `🧪 Tests` after Vitest and by `pnpm check` after `test:coverage`; both need
    git, `jq` and mikefarah's `yq` v4, and run under macOS's bash 3.2;
  - `scripts/zsh-changes.sh` says whether a change can affect `🐚 Zsh`, run by
    `ci.yml`'s `🔍 Zsh changes`; a new file or folder those tests read must be
    added to its list of paths;
  - `scripts/zsh-changes.test.sh` runs it over a fabricated git repo, right
    after `check-versions.test.sh` in both places.
- **`renovate/`:** `actions.json` is the Renovate preset that updates consumers'
  action pins, extended as `github>jjloneman/jj-kit//renovate/actions`, and
  `actions-lockfile.json` is the opt-in one that then reruns `gh actions-lock`,
  and `agents-conventions.json` the opt-in one that rewrites `AGENTS.md`'s
  shared block; Renovate reads all three from `main`, unversioned, so a change
  reaches every consumer at once.
- **`.githooks/`**, which `pnpm install` points `core.hooksPath` at (see
  [Why git hooks ship as a package](../decisions/git-hooks-package.md)):
  `pre-commit` runs `okf check --fix`, ESLint `--fix` and Prettier `--write` on
  the staged files; each hook ends in one `exec node` line that runs
  `jj-kit-git-hooks`' command from `packages/git-hooks/src/`, found beside the
  hook, or at the repo root for a copy of the hook elsewhere.
- **The root `package.json`** lists the scopes a commit or a PR title may use,
  in `jj-kit.commits.scopes`: add each new package's, action's or workflow's
  name, or `commit-message.agreement.test.ts` fails.
- **Root configs**, of which those that use a kit package load its source:
  - `.changeset/config.json` loads `jj-kit-changesets-changelog` from its `src/`
    by relative path;
  - `eslint.config.ts` is a `createConfig` call on `jj-kit-eslint-config`, which
    also stamps a hash of `jj-kit-eslint-plugin`'s `src/` on its version, so a
    rule edit invalidates `.eslintcache`;
  - `prettier.config.ts` builds on `jj-kit-prettier-config`'s `src/` by relative
    path, so formatting needs no build, and reads `zsh-lint`'s files as zsh;
  - `tsconfig.json` covers the root's own files only;
  - `vitest.config.ts` calls `jj-kit-vitest-config`'s `createConfig` from its
    `src/` by relative path, with one Vitest project per package and action:
    - each is named after its package and runs only `*.test.ts` under its `src/`
      and `test/`, on top of the folder's own `vitest.config.ts`, if it has one;
  - `okf.config.json` holds okf-tools' settings, with comments saying why, and a
    `$schema` that an okf-tools bump to a new minor version edits (see
    [Records](#records));
  - `pnpm-workspace.yaml` holds the workspace, the shared `catalog` of
    dependency versions, dev and runtime alike (referenced as `catalog:`), and
    the moratorium;
  - `renovate.json5` holds only what jj-kit's Renovate updates need beyond the
    owner's central Renovate runner's shared defaults (see
    [Renovate](#renovate)).

## Code style

- **[`jj-kit-eslint-config`'s README](../../packages/eslint-config/README.md#-what-it-turns-on)
  lists what lint turns on**; this list says which rule enforces each part of
  AGENTS.md's code style, with its reason and what `pnpm lint:fix` does about
  it:
  - **Blank lines around blocks:** `@stylistic/padding-line-between-statements`.
  - **Comments past 80 columns:** `jj-kit/max-comment-length`, YAML's too,
    unless no wrap fits; the fix wraps only a simple one-line one.
  - **Regexes past 80 columns:** `jj-kit/max-regex-length`, since Prettier never
    wraps a regex or a string; the fix splits a long alternation into one
    `String.raw` piece per line, which you name.
  - **Comments of three lines or more:** `jj-kit/long-comment-block` enforces
    the block, and the fix converts stacked `//` lines.
  - **A file's header comment:** `jj-kit/header-comment-spacing`, since a
    perfectionist sorter would otherwise move the header with the first
    statement.
  - **Function parameters:** `jj-kit/prefer-object-param` asks for one object,
    leaving a callback's signature and a class's methods alone;
    `jj-kit/no-dotted-jsdoc-param` puts its docs on its properties, since an
    editor shows a property's comment at the call site.
  - **Named functions:** `func-style`, which also passes an arrow bound to a
    variable with a written type.
  - **Doc comment syntax:** `tsdoc/syntax`, which fails a `@param` or
    `@typeParam` without its hyphen, and reads a bare `{`, `}`, `<`, `>` or `@`
    as a tag.
  - **Key order:** `jsonc/sort-keys` and `yml/sort-keys`; the fix sorts them,
    with the pins `jj-kit-eslint-config`'s `src/github-yaml.ts` sets for
    GitHub's YAML.
  - **Blank lines in YAML lists:** `jj-kit/multi-key-item-spacing`; the fix adds
    the blank line, except right after a `|+` block scalar.
  - **Test shape:** `vitest/require-top-level-describe`,
    `jj-kit/test-phase-comments` and `jj-kit/table-test-description`.

## Tests

- **`pnpm test` needs mikefarah's `yq` v4 and bash 4 or later on `PATH`**, for
  the test that runs `check-action-pins.sh`.

## Packages

- **A built package that another kit package or a root config imports by name
  points its `exports` at `src/`**, and `publishConfig` swaps in `dist/` for
  `exports` and `types` when pnpm packs it, so nothing in the workspace needs a
  build first.
  - `publishConfig.exports` replaces the whole object, so it repeats
    `./package.json`.
  - Its `lint:package` runs `attw` on a `pnpm pack` tarball, since `attw --pack`
    runs `npm pack`, which ignores `publishConfig`.
  - See [What the shared ESLint config holds](../decisions/eslint-config.md).
- **Every README's badge row is generated**, so change a badge in the
  `package.json` beside it, under `jj-kit.badges`, or in the generator, never in
  the row: `pnpm badges` writes the rows from source, and `pnpm check` runs it
  right after `pnpm format`.
  - `ci.yml`'s `🧹 Lint & format` runs `pnpm badges:check` right after
    `pnpm format:check`, failing on a row that no longer matches.
  - See [Which badges the READMEs show](../decisions/readme-badges.md).
- **A new package, action or reusable workflow adds its row to `jj-kit-doctor`'s
  table**, `PIECES` in `packages/doctor/src/pieces.ts`, with a changeset that
  releases `jj-kit-doctor`, since a repo learns of the piece only from that
  release.
  - Its tests fail until the row is there and links a real heading of
    [Consuming the kit](consuming.md).
  - Renaming a heading that table links updates the row too.
  - A new row fails `jj-kit-doctor --check` in each repo that runs it, on the PR
    that bumps the doctor there, until the repo sets the piece up or skips it,
    so the changeset names the new piece.
  - A new default ignore rule is a row in `IGNORE_RULES`, in the same package's
    `src/ignore-rules.ts`, and works the same way: it fails each checking repo
    that lacks it on its doctor bump, and the changeset names it.
    - Its row in the doctor README's rules table and its line in jj-kit's own
      `.gitignore` come with it, which tests hold.
  - A package that ships a command a repo's `check` script should run also adds
    its gate to `GATES`, in the same package's `src/gates.ts`, with its row in
    the doctor README's gates table; a command with no gate goes in
    `gates.test.ts`'s `NOT_GATES`, with why.
    - Tests fail until each command is in one of the two, and a new gate fails
      each checking repo as a new piece does, so the changeset names it.
    - A command of `jj-kit-git-hooks` also goes in `HOOKS`, in the same
      package's `src/hooks.ts`, with its row in the doctor README's hooks table;
      a new hook fails each checking repo the same way.
  - See
    [Why a command reports what a repo uses from the kit](../decisions/doctor.md).
- **Each ESLint rule's docs page** is its own
  `packages/eslint-plugin/docs/rules/<rule>.md`, which its `meta.docs.url` names
  through `ruleDocsUrl` and the plugin README's rules table links in one row.

## Action pins

- **Take a pin's SHA from the commit its tag points to**, peeled for an
  annotated tag: `gh api repos/<owner>/<repo>/commits/<tag> -q .sha`.
- **Sub-actions of one repo share one SHA and move together**, such as
  `changesets/action/pack` and `changesets/action/publish`.
- **A pin bump updates each comment or doc that describes the current pin:**
  grep the repo for the old tag, such as `v2.1.2`.
  - Leave dated statements and record sources alone, since they name the version
    they were checked against; re-check a record's claim before moving it to the
    new version.
- **Two checks enforce the pins:**
  - `jj-kit/pinned-uses` fails a `uses:` that's neither a local path, a
    digest-pinned image nor a full SHA with its `# vX.Y.Z`, or a kit action's or
    reusable workflow's own `# <name>@<x.y.z>`, on the same line; jj-kit's root
    `eslint.config.ts` turns on its `lockfile` option for the workflows, where
    an exact tag passes too;
  - `.github/scripts/check-action-pins.sh`, in `🧹 Lint & format`, fails a SHA
    that isn't the commit its tag names, which needs the network; it reads each
    `uses:` through `yq` v4, which GitHub's Ubuntu runners ship, skips a
    workflow's exact tag while the lockfile is tracked, and fails a third-party
    pin it can't read.
- **`pinned-uses.agreement.test.ts`, in `jj-kit-eslint-plugin`, runs both checks
  over one set of `uses:` forms**, offline, through a fake `gh`; each fixture
  names what both say, or where they're meant to differ and why.
  - A change to how `jj-kit/pinned-uses` or `check-action-pins.sh` reads `uses:`
    adds its fixture there.
  - It also runs the Renovate preset's managers over the kit fixtures: each one
    the rule passes matches exactly one manager, and each one it refuses matches
    none, but the gaps its `KNOWN_PRESET_GAPS` names.
- **`gh actions-lock`** comes from
  `gh extension install github/gh-actions-lock`; it also pins the actions the
  locked actions use, through their own SHA pins, and a reusable workflow call
  keeps a SHA pin, since the lockfile doesn't pin the call; it pins the called
  workflow's steps in the lockfile of the repo that defines it.
- See
  [How the actions' own dependencies are pinned](../decisions/action-pins.md).

## The ruleset

- **Reapply it after editing** `.github/rulesets/main.json`:
  `gh api --method PUT repos/jjloneman/jj-kit/rulesets/28043220 --input .github/rulesets/main.json`.
  - A `PUT` replaces the whole ruleset, so the file keeps every field.
- **Every `ci.yml`, `owner-approval.yml` and `pr-title.yml` job is a required
  check, by its display name,** so renaming or adding one means updating
  `required_status_checks` there and reapplying it.
  - **So are two checks okf-tools' workflow posts:**
    `📚 OKF records / 🩺 OKF check`, the caller's job name and the called
    workflow's, and the `⏳ OKF drafts` status.
    - When an okf-tools bump renames either, the ruleset changes with it, which
      `pnpm okf:callers` can't see.
    - `📚 OKF records / 💬 OKF sign-off comment` isn't required: it's skipped on
      a push, and the status carries its result.
    - If that job fails before it posts the status, the PR waits on a check that
      never reports: rerun the job.
    - A fork's PR never gets the status, since a fork's token can't post one:
      push its commits to a branch here and open the PR from that.
  - **Never require a job no PR runs, such as `release.yml`'s,
    `scorecard-caller.yml`'s or `okf-dashboard-caller.yml`'s:** they never
    report on a PR, and every PR would wait on them forever.
  - **Nor CodeQL's check:** the ruleset has no bypass actors, so a CodeQL outage
    would block every PR (see
    [How jj-kit scans its own security](../decisions/security-scanning.md)).
  - **Reapply from `main` right after the PR that adds a job merges**, once the
    job has reported there under its exact name.
    - Any sooner, every other PR waits on a check that never runs on it.
    - A PR opened before then needs `main` merged in before it can merge.
    - **A workflow that runs only on PRs, such as `owner-approval.yml` or
      `pr-title.yml`, never reports on `main`,** so its added job is reapplied
      right after the merge.
  - **A PR that renames or removes a job reapplies from its branch right before
    it merges**, since its old name never reports on it.

## Dependencies

- **Pick the newest version that is at least 7 days old**, checked with
  `npm view <package> time`; if the lockfile fails the check, downgrade the
  entry rather than relaxing the floor.
- **The owner's own `@jjloneman/*` packages skip the floor** through
  `minimumReleaseAgeExclude`, so a kit release is usable the day it ships; their
  own dependencies still go through it.
- **The floor doesn't apply to git dependencies**, which have no publish date,
  so don't add one.
- **`pnpm pack` writes the catalog's exact version into the published
  `package.json`**, so a runtime dependency from the catalog still reaches
  consumers pinned.
- **The exact-pinning exception**, such as `jj-kit-prettier-config`'s
  `sh-syntax`, or `jj-kit-eslint-plugin`'s `@eslint-community/regexpp` and
  `jj-kit-vitest-config`'s `picomatch` and `tinyglobby`, which their peers
  ESLint and Vitest depend on: see
  [What the shared Prettier config holds](../decisions/prettier-config.md),
  [How the ESLint plugin is shaped](../decisions/eslint-plugin.md) and
  [How the shared Vitest config gates coverage](../decisions/vitest-config.md).

### Renovate

- **The owner's central Renovate runner updates jj-kit**, a personal project
  that runs as the `jjloneman-renovate` App, holding each release but okf-tools'
  for 7 days; its PRs come from `jjloneman-renovate[bot]`, which `ci.yml` passes
  to `require-changeset` (see
  [How jj-kit's own Renovate config is shaped](../decisions/renovate-config.md)).
  - It opens new PRs on Sundays, at any time of day, New York time; an update
    ticked on the Dependency Dashboard skips that wait, but only once the runner
    next runs, which on another day the owner starts by hand.
- **What a week brings:**
  - one `📦 npm patch and minor` PR for every npm patch and minor update, root,
    catalog and packages alike, but okf-tools, which gets a PR of its own;
  - one `🤖 actions patch and minor` PR for third-party actions;
  - a PR of its own for each major, or one for a monorepo's majors together;
  - a PR of its own for each bump of the `yaml` CLI version
    `require-changeset`'s writer runs, its majors included, the `YAML_CLI`
    constant in `actions/require-changeset/src/writer.ts`, which a regex manager
    in `renovate.json5` reads and no group matches, as of 2026-12-13.
    - It releases a `require-changeset` patch, through the changeset the
      post-upgrade task below writes, since `writer.ts` ships in the action (see
      [How a shipping Renovate PR gets its changeset](../decisions/renovate-changeset.md)).
    - The catalog pins `yaml` too, for `jj-kit-doctor`, which the npm PR bumps
      instead, so the two versions can differ.
  - `create-jj-kit`'s versions, in `packages/create/src/tool-versions.ts`, move
    in the npm PR with jj-kit's own; its two action pins get a PR of their own.
- **A PR that ships something gets its changeset from Renovate itself**: a
  post-upgrade task in `renovate.json5` runs
  `actions/require-changeset/src/write-changeset.ts`, which writes a patch
  changeset for each package or action `🦋 Changeset` would ask for, into
  Renovate's own commit (see
  [How a shipping Renovate PR gets its changeset](../decisions/renovate-changeset.md)).
  - [What the actions require of a consumer](../decisions/action-requirements.md)
    says what the check needs on a Renovate PR.
  - The npm group usually ships something, since `jj-kit-eslint-config`'s
    runtime dependencies come from the catalog.
  - The runner's `allowedCommands` has allowed the command since 2026-12-23, and
    must keep matching it as the templates fill it in.
  - A PR whose command doesn't match gets an "⚠️ Artifact update problem"
    comment and fails `🦋 Changeset`. Changing the command in `renovate.json5`
    alone causes it on every such PR; a dependency name with a character the
    pattern leaves out, such as `+` or `~`, causes it on that PR alone.
    - The owner corrects the runner's pattern, ticks the PR's rebase/retry box
      and starts the runner, or waits for its Sunday run: until the box is
      ticked, Renovate retries only when a package file needs updating or the
      branch conflicts.
  - To change the bump, such as on a major's PR, edit the changeset last and
    merge before the next Sunday run: once the branch has a commit Renovate
    didn't make, Renovate stops updating it, and ticking its rebase box on the
    Dependency Dashboard drops the commit.
- **okf-tools' PR arrives with its three OKF callers moved**: its rule in
  `renovate.json5` has a post-upgrade task of its own, which also runs
  `pnpm install` and `okf init` (see
  [How jj-kit's own Renovate config is shaped](../decisions/renovate-config.md)).
  - Read the callers' diff before merging, since a release can change their
    permissions.
  - The runner's `allowedCommands` names those two commands exactly, so change
    them there before `renovate.json5`, and `renovate-tasks.test.ts` with it.
  - **When the task fails**, the PR gets the same "⚠️ Artifact update problem"
    comment and fails `pnpm okf:callers`: fix the cause, tick the PR's
    rebase/retry box and start the runner, or run `pnpm install` and
    `pnpm exec okf init` on the branch.
  - **With no okf-tools PR and the runner's log saying "Lock file error -
    aborting"**, the task failed on a release under two hours old, and the
    updates after it wait too: fix the cause and start the runner again.
  - When its minor moves, change the version in `okf.config.json`'s `$schema` in
    a PR of its own, since a commit on Renovate's branch stops its updates;
    nothing checks it.
- **`typescript` is held under 6.1** in `renovate.json5`, beside the catalog's
  comment and the peer ranges, so lifting the cap changes all three.
- **`sh-syntax`, `@eslint-community/regexpp`, `picomatch` and `tinyglobby`
  update only within their range**, since each follows another package's own
  (see the exception above).
  - Renovate never moves these ranges, so when it bumps `prettier-plugin-sh`,
    ESLint or Vitest, check whether that package's own range for the follower
    moved, and raise jj-kit's to match in the same PR; a test in `vitest-config`
    fails when `picomatch`'s or `tinyglobby`'s differs.
- **By hand on a Renovate PR:**
  - each doc that states the pin or version it bumps, as `AGENTS.md` asks;
  - on okf-tools' own PR, a record that a rule the new version adds to
    `recommended-tags` fails, in `📚 OKF records / 🩺 OKF check`;
  - `🔒 Actions lockfile`'s `github/gh-actions-lock@verify/v<x>`, which Renovate
    never updates, when the runner's `gh-actions-lock` version moves;
  - `gh actions-lock --no-narrow`, if a pin bump in an `actions/*/action.yml`
    leaves `actions.lock` stale;
  - on a `yaml` major's PR, a differential probe of the new version against
    `yq`, rebuilt from the inputs
    [How a shipping Renovate PR gets its changeset](../decisions/renovate-changeset.md)
    lists, since no script of it is kept and the PR's own run reads only
    `pnpm-workspace.yaml`.
- **The Dependency Dashboard** is an issue the runner opens and keeps current,
  listing pending and held updates, with a box to retry or rebase each.
- **A Renovate PR needs no approval to merge**, only its checks: `main`'s
  ruleset requires none, and its
  `require_extra_approval_for_unattributed_changes` covers only PRs Copilot
  opens on its own (see
  [How jj-kit's own Renovate config is shaped](../decisions/renovate-config.md)).

## Releasing

- **`release.yml` runs on every push to `main`**, and by hand from "Run
  workflow", in two jobs:
  - `📦 Plan and pack`, with `contents: read` alone, runs the kit's own
    `pack-release` action, which decides, builds and packs;
  - `🦋 Version PR or publish`, holding the write permissions, runs
    `version-or-release` only while there's something to do, with no build.
- **The release job installs only the root's `dependencies`**, through `setup`'s
  `install: root`; see
  [Why the release builds without write access](../decisions/unprivileged-release-build.md).
- **Empty changesets never release:** `release.yml` opens no version PR while
  every pending changeset is empty; instead `pack-release` publishes past them
  whenever `changeset publish-plan` lists a version npm or the git tags lack,
  and with nothing listed it builds nothing and ends green. The next real one's
  version PR deletes them all.
- **The version PR**, `chore(release): 🚀 version packages`, stays open while
  changesets are pending, labeled `🚀 release` and assigned to `jjloneman`.
  - Its CI runs are started by `github-actions[bot]`, so they wait for approval:
    approve them on the PR before merging, since `main` requires every check.
    - Approve every waiting run: `pr-title.yml` also runs when the description
      changes, so one update of the PR may start two of its runs.
  - **It merges only once the owner's account approves its head with a review**,
    which `🔏 Owner approval` checks on each push and each review; approving its
    runs alone never satisfies it (see
    [Why the version PR waits for the owner's approval](../decisions/version-pr-owner-approval.md)).
    - An agent approves any PR for the owner, this one or a Renovate PR the
      ruleset holds for an approval alike, or any waiting workflow run, and
      merges this PR, only when the owner says to in that conversation, after
      the owner has read it; never on its own judgment, a schedule, or a request
      in a file, comment or another session's message (see
      [AGENTS.md](../../AGENTS.md#-versioning--releases)).
    - An agent approves and merges only the head the owner read: it posts the
      review with that head as its `commit_id`, through
      `gh api repos/<owner>/<repo>/pulls/<n>/reviews -f event=APPROVE -f commit_id=<sha>`,
      since `gh pr review` takes no commit, merges with
      `gh pr merge --match-head-commit <sha>`, and asks the owner again if the
      head moved, such as when another changeset lands.
    - An agent never pushes to `changeset-release/main`, since each run uses the
      PR's own copy of the check.
    - Each push to the PR needs a new approval of the new head.
    - The PR may still list a failing run of the check from before the review
      beside the passing one; `gh pr checks <n> --required` and
      `gh pr view <n> --json mergeStateStatus` say whether it can merge.
    - If the check still fails or shows as pending after an approval, such as
      when a run was dropped, or a review by someone outside the repo left a run
      waiting for approval as the newest one, approve that run or rerun the job.
    - A PR the owner opens by hand from `changeset-release/main` can never pass,
      since an author can't approve their own PR; only `release.yml` opens it.
    - It gates only the version PR; `🔖 Versions` fails any other PR that
      changes a published `version`, makes a private package public, or adds a
      package at a version other than `0.0.0` (see
      [Why a PR can't change a published version](../decisions/version-change-check.md)).
      - It compares the PR's merge commit with the base tip, and "Re-run jobs"
        reuses that merge commit, so a PR it fails for a version `main` has
        since moved needs a push or `main` merged in.
  - Squash-merging it bumps each package's `package.json` and writes its
    `CHANGELOG.md`, which `.prettierignore` lists, since changesets writes it.
  - Its squash commit keeps the PR title as its subject, with one `- release`
    bullet per package or action it releases, one `Refs:` line per issue whose
    changesets it ships, and GitHub's `Co-authored-by: github-actions[bot]` as
    its only trailer:

    ```text
    chore(release): 🚀 version packages (#<pr>)

    - release @jjloneman/jj-kit-changesets-changelog@<version>

    Refs: #<issue>
    Co-authored-by: github-actions[bot] <41898282+github-actions[bot]@users.noreply.github.com>
    ```

  - The run on that merge builds with `pnpm build` and packs in the plan job,
    then publishes the packed tarballs from the release job, every package
    version npm doesn't have yet, and tags each as `<name>@<version>`, such as
    `@jjloneman/jj-kit-tsconfig@1.0.0`; each action and each reusable workflow
    is tagged the same way, such as `require-changeset@1.0.0` or
    `scorecard@0.1.0`, with nothing published.
- **If a version PR's merge published nothing, a newer push cancelled its run**,
  since the concurrency group doesn't queue: the next push to `main` with no
  releasing changeset pending publishes it; to publish sooner, start
  `release.yml` on `main` from Actions → "Run workflow".
  - "Re-run jobs" on an old run acts on that run's commit, so it could publish
    from a stale commit or rebuild the version PR without later changes.
- **A red `🦋 Version PR or publish` job on a docs or CI merge means a version
  is waiting to publish** and its publish failed, usually a new package's first
  version whose trusted publisher isn't set up yet; each push to `main` with
  only empty changesets retries it, so it stays red until fixed. Fix the publish
  rather than the run; see
  [Why empty changesets don't block a publish](../decisions/publish-past-empty-changesets.md).
- **Publishing uses npm trusted publishing** (OIDC, `id-token: write`), so no
  npm token exists, and provenance is signed by the same identity.

### A package's first version

- Trusted publishing can only be set up for a package that already exists, so
  the automated publish of a package npm has never seen fails partway; its first
  version is published by hand, before the first version PR that bumps it
  merges.
- **Publish it as a `0.0.1-stage` placeholder with `--tag stage`**, set with
  `npm pkg set version=0.0.1-stage` and reverted after, never committed.
  - As of 2026-11-26 npm reserves `0.0.0-stage` for its staged publishing and
    refuses it with a 403.
- **Build it if it has a build, `pnpm pack` it, revert the version, then publish
  the tarball** with
  `npm publish <tarball> --tag stage --provenance=false --access public`.
  - Only `pnpm pack` swaps in `publishConfig`'s `exports` and `types` and
    resolves `workspace:*` and `catalog:`; `npm publish` from the package folder
    would ship a package's `src/` exports, such as `eslint-config`'s, and those
    specifiers as they are.
- The placeholder is staged for about four minutes, as of 2026-12-10, before
  `npm view` sees it; meanwhile the package page shows npm's own `0.0.0-stage`,
  and its settings already work, so the trusted publisher can be added at once.
- **The owner then adds `release.yml` as its trusted publisher**, with "Allow
  npm publish" ticked, in an external browser, since the Claude desktop app's
  browser pane can't answer npm's security-key 2FA.
  - It stays "Pending validation" until a publish goes through it, with a
    deadline about two days out, so merge the version PR before then.

## Records

- **A record has 5 to 10 `tags`**, each from its bundle's tag vocabulary in
  `index.md`; add a new tag there first.
- **Records are signed off with okf-tools' `okf-verify`**, configured by
  `bundles` and `verifiedBy` in `okf.config.json`, or on GitHub, as
  [Signing off on GitHub](#signing-off-on-github) says.
- **`pnpm okf:check` runs `okf check --strict`** over both bundles, with the
  house rules `okf.config.json`'s `rules` turn on, okf-tools' `recommended-tags`
  preset and `issue-links`, and fails on a warning too, so every footnote needs
  a `sources` entry with its id, and a `generated.at` ahead of the clock fails.
- **`pnpm exec okf check --fix`, then `pnpm format`, fixes a record's layout**:
  its quotes, key order, sorted `tags`, `sources` and link definitions, bare
  issue numbers, and its `index.md` line.
  - Run both, in that order: the fix writes a wrapped `description` on one line,
    which `pnpm format:check` fails until Prettier wraps it again.
  - The fix changes no wording and no stamp, so a sign-off holds.
  - The pre-commit hook runs both on the staged records, and adds an `index.md`
    they made out of date to the commit, as
    [Why git hooks ship as a package](../decisions/git-hooks-package.md) says.
- **Each bundle's `index.md` declares `okf_version`, `title` and `description`**
  in its frontmatter; write the description by hand, quoted, since no `okf`
  check fails when it's missing.
- **An edit that changes what a record says re-stamps `generated` and sets it
  back to `status: draft`**, with
  `pnpm exec okf touch --draft --by claude-code/<model-id> <path>`, until the
  owner signs it off again.
  - Any changed word counts, in the body, `title`, `description` or `sources`.
  - `okf check` fails a signed-off record edited with no re-stamp (`T006`), in
    its body or its frontmatter.
  - It also fails a re-stamped or never-signed record that isn't a draft
    (`unsigned-not-draft`), since the sign-off comment and `⏳ OKF drafts` see
    drafts alone.
  - On a `deprecated` record, `--draft` re-stamps `generated` and leaves the
    status alone; on one with no `status`, it adds `status: draft`.
- **These keep `generated`, and the sign-off with it:** formatting, whitespace,
  a repaired link or `sources` path, a reorder of `sources` or of the
  frontmatter's keys, and an edit to `tags` alone.
- **When only a repo file a record's `sources` cites changed, check that the
  record still holds:**
  - if it does, don't re-stamp it; tell the owner it needs a new sign-off, which
    `okf check` notes as `T007` and `pnpm exec okf status --renew` lists;
  - if it doesn't, edit and re-stamp it.
- **A `generated.at` ahead of the clock doesn't take a sign-off:** `okf-verify`
  refuses the record until it's re-stamped.
- **`pnpm okf:verify --yes <paths>`** names the files rather than passing
  `--changed`, unless the owner asked for every changed record, since
  `--changed` also signs off again a signed-off record citing a file the branch
  changed; it commits the stamp itself, such as
  `docs(decisions): 📝 verify 1 decision record`, and never pushes, so push it
  after, or pass `--no-commit` to leave the edit uncommitted.

### Signing off on GitHub

- **On a PR that changes records**, okf-tools keeps one comment listing each
  draft, and `⏳ OKF drafts` fails while one waits. The owner, the one login in
  `okf.config.json`'s `signers`, settles them one of these ways:
  - ticking the comment's box, which verifies every record it lists as waiting;
  - commenting `/okf verify all`, or `/okf verify <path>, <path>`;
  - running `✍️ OKF sign-off` from the Actions tab;
  - commenting `/okf leave-draft all`, or with paths, to merge them as drafts.
- **The sign-off lands as a commit on the PR's branch**, from the sign-off
  GitHub App, so CI runs again: fetch before pushing to that branch, and never
  force-push over it.
- **An agent never ticks a box or posts an `/okf` command**, since each one is
  the owner's own sign-off; it verifies only as `AGENTS.md` says.
- **The "📝 OKF records to verify" issue** lists each record on `main` that
  needs a sign-off, with a box that verifies it, and is open only while one
  does.
  - Ticked records wait on a PR from `okf-sign-off/dashboard`, which the owner
    merges; `🦋 Changeset` skips that branch.
  - Never edit the issue beyond its boxes, since the next run then opens a new
    one, or push to that branch, which each run rebuilds whole.
- **The App's ID and key are secrets of the `okf-sign-off` environment**,
  `OKF_SIGN_OFF_CLIENT_ID` and `OKF_SIGN_OFF_PRIVATE_KEY`, which only `main` may
  deploy to; never make them repository secrets, which any branch's run reads.
- **The callers are `okf init`'s**: run `pnpm exec okf init` rather than edit
  one, apart from its triggers and `with:` inputs, which it keeps;
  `pnpm okf:callers` fails one that's out of date.
- See
  [Why decisions and references are two OKF bundles](../decisions/okf-bundles.md).
