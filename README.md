# jj-kit

<!-- jj-kit-badges:start -->

[![CI](https://img.shields.io/github/actions/workflow/status/jjloneman/jj-kit/ci.yml?branch=main&label=CI&logo=githubactions&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/github/license/jjloneman/jj-kit?logo=opensourceinitiative&logoColor=white)](LICENSE)
[![OpenSSF Scorecard](https://img.shields.io/ossf-scorecard/github.com/jjloneman/jj-kit?label=OpenSSF%20Scorecard)](https://scorecard.dev/viewer/?uri=github.com/jjloneman/jj-kit)
[![Node >=26](https://img.shields.io/badge/node-%3E%3D26-5FA04E?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![pnpm version jj-kit uses](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2Fjjloneman%2Fjj-kit%2Fmain%2Fpackage.json&search=%22packageManager%22%3A%20%22pnpm%40%28%5B0-9%5D%2B%5C.%5B0-9%5D%2B%5C.%5B0-9%5D%2B%29&replace=%241&label=pnpm&color=F69220&logo=pnpm&logoColor=white)](https://pnpm.io/)
[![TypeScript version jj-kit uses](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2Fjjloneman%2Fjj-kit%2Fmain%2Fpnpm-workspace.yaml&search=%5Cn%20%20typescript%3A%20%28%5B0-9%5D%2B%5C.%5B0-9%5D%2B%5C.%5B0-9%5D%2B%29%5Cn&replace=%241&label=TypeScript&color=3178C6&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![ESLint](https://img.shields.io/badge/lint-ESLint-4B32C3?logo=eslint&logoColor=white)](https://eslint.org/)
[![Vitest](https://img.shields.io/badge/tests-Vitest-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev/)

<!-- jj-kit-badges:end -->

🧰 My shared repo kit: lint, format, TypeScript, release and CI configs every
repo inherits

> 🚧 Under construction: the workspace, its tooling and the release pipeline are
> in place, and the packages are on their way.

- **The problem:** every one of my repos used to copy the same ESLint, Prettier,
  TypeScript, git hook, changelog and CI setup, and the copies drifted.
- **jj-kit is the one home for all of it:** each piece ships as an npm package
  under `@jjloneman/jj-kit-*` or as a composite GitHub Action, and
  `@jjloneman/create-jj-kit` starts a repo with them.
- **Each piece is versioned on its own**, so a fix lands once and Renovate
  carries it everywhere.

## 📖 Table of contents

- [📦 Packages](#-packages)
  - [jj-kit-changesets-changelog](#jj-kit-changesets-changelog)
  - [jj-kit-eslint-config](#jj-kit-eslint-config)
  - [jj-kit-eslint-plugin](#jj-kit-eslint-plugin)
  - [jj-kit-prettier-config](#jj-kit-prettier-config)
  - [jj-kit-tsconfig](#jj-kit-tsconfig)
  - [jj-kit-vitest-config](#jj-kit-vitest-config)
  - [jj-kit-git-hooks](#jj-kit-git-hooks)
  - [jj-kit-agents-conventions](#jj-kit-agents-conventions)
  - [jj-kit-agents-size](#jj-kit-agents-size)
  - [jj-kit-readme-badges](#jj-kit-readme-badges)
  - [jj-kit-doctor](#jj-kit-doctor)
  - [jj-kit-zsh-lint](#jj-kit-zsh-lint)
  - [create-jj-kit](#create-jj-kit)
- [🎬 Actions](#-actions)
  - [require-changeset](#require-changeset)
  - [pack-release](#pack-release)
  - [version-or-release](#version-or-release)
  - [owner-approval](#owner-approval)
  - [pr-title](#pr-title)
  - [setup](#setup)
- [🔁 Reusable workflows](#-reusable-workflows)
  - [scorecard](#scorecard)
- [📚 Design decisions](#-design-decisions)
- [🛠️ Contributing](#️-contributing)

## 📦 Packages

- Each package is published to npm under `@jjloneman/`, with its own version and
  `CHANGELOG.md`.
- [Consuming the kit](docs/references/consuming.md) shows how to install and
  wire each one.

### [jj-kit-changesets-changelog](packages/changesets-changelog)

[![jj-kit-changesets-changelog on npm](https://img.shields.io/npm/v/@jjloneman/jj-kit-changesets-changelog?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-changesets-changelog)

- A Changesets changelog formatter that prefixes each line with the gitmoji and
  scope of the commit that added the changeset, which after a squash merge is
  the PR title.
- Its [README](packages/changesets-changelog/README.md) has the line format, the
  config line and a sample changelog.

### [jj-kit-eslint-config](packages/eslint-config)

[![jj-kit-eslint-config on npm](https://img.shields.io/npm/v/@jjloneman/jj-kit-eslint-config?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-eslint-config)

- A typed, flat ESLint config, which jj-kit's own `eslint.config.ts` calls:
  - strict typed TypeScript, with booleans named as questions, named functions
    as `function` declarations that take one object over several parameters, and
    blank lines around comments, loops, `if`, `switch` and `try` statements, and
    statements that wrap;
  - sorted JSON and YAML keys, a blank line around each multi-key YAML list
    item, and `package.json` opening with `name`, `version` and `description`;
  - GitHub's YAML alphabetized, with identity and conditions first, the long
    block last, every job and step name opening with an emoji, and every `uses:`
    pinned;
  - Vitest's rules for test files, and a comment for each phase of a test, with
    `vitest`.
- Call `createConfig` with the repo's root, then add the repo's own rules after
  it:

  ```ts
  import { createConfig } from "@jjloneman/jj-kit-eslint-config";
  import { defineConfig } from "eslint/config";

  export default defineConfig(
    createConfig({ tsconfigRootDir: import.meta.dirname, vitest: true }),
    { files: ["scripts/**/*.ts"], rules: { "no-console": "off" } }
  );
  ```

- Its [README](packages/eslint-config/README.md) has every option and its
  default.

### [jj-kit-eslint-plugin](packages/eslint-plugin)

[![jj-kit-eslint-plugin on npm](https://img.shields.io/npm/v/@jjloneman/jj-kit-eslint-plugin?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-eslint-plugin)

- The kit's own ESLint rules, under the `jj-kit/` namespace, with a
  `recommended` config that turns its JavaScript rules on.
- **`jj-kit/no-dotted-jsdoc-param`** reports a TSDoc `@param options.key`, since
  no editor tooltip reads a dotted param; the doc belongs on the property in the
  type literal.
- **`jj-kit/no-first-only-replace`** reports a `.replace` that changes only the
  first match of a mark nearly always meant everywhere, such as
  `text.replace("\n", "\r\n")`, and suggests `replaceAll`.
- **`jj-kit/header-comment-spacing`** wants a blank line between a file's header
  comment, such as a block or a `// @ts-check` pragma, and its first import,
  re-export or declaration, which perfectionist's `sort-imports`, `sort-exports`
  or `sort-modules` would otherwise move the header with, and adds it with
  `--fix`.
- **`jj-kit/long-comment-block`** turns three or more stacked own-line `//`
  lines into a starred `/* … */` block with `--fix`; `jj-kit-eslint-config`
  keeps a test's phases, such as `// Given - …`, apart.
- **`jj-kit/max-comment-length`** reports a comment that runs past 80 columns,
  in JavaScript, YAML or JSONC, since Prettier never wraps one, unless no wrap
  could bring it there, such as a line holding a long URL, or it's a directive
  or a pin's tag; `--fix` wraps a one-line doc comment, or a lone `//` one onto
  a second line, when that takes no judgment.
- **`jj-kit/max-regex-length`** reports a regex that runs past 80 columns, where
  Prettier can't wrap it, and splits a long alternation into one `String.raw`
  piece per line with `--fix`.
- **`jj-kit/pinned-uses`** reports a GitHub Actions `uses:` that isn't a local
  path, a `docker://` image pinned by digest, or a full SHA with its `# vX.Y.Z`
  tag or, for a kit action or reusable workflow, its own `# <name>@<x.y.z>` tag.
  Its `lockfile` option also passes an exact tag a workflow lockfile pins. It
  reads YAML, so `recommended` leaves it out, and `jj-kit-eslint-config` turns
  it on for GitHub's YAML.
- **`jj-kit/multi-key-item-spacing`** wants a blank line around a YAML list item
  that's a mapping with more than one key, such as a workflow step with `with:`,
  and adds it with `--fix`; `jj-kit-eslint-config` turns it on for every YAML
  file.
- **`jj-kit/emoji-job-step-names`** wants every GitHub Actions job's and named
  step's `name` to open with an emoji; `jj-kit-eslint-config` turns it on for
  GitHub's YAML.
- **`jj-kit/prefer-object-param`** reports a named function with two or more
  parameters, which reads better taking one object; it leaves alone a callback,
  inline or passed by name, and a function with a written type.
- **`jj-kit/table-test-description`** wants every `test.each` and
  `describe.each` title to hold `$description`, and each row a `description`;
  `jj-kit-eslint-config`'s `vitest` option turns it on.
- **`jj-kit/test-phase-comments`** wants a comment for each phase a test marks,
  such as `// Given - a failed entry`, and at least one in every test; `--fix`
  adds a blank line between two stacked ones, and `jj-kit-eslint-config`'s
  `vitest` option turns it on.
- Its [README](packages/eslint-plugin/README.md) has the setup and a table
  linking each rule's page, which has a failing and a passing example.

### [jj-kit-prettier-config](packages/prettier-config)

[![jj-kit-prettier-config on npm](https://img.shields.io/npm/v/@jjloneman/jj-kit-prettier-config?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-prettier-config)

- A shared Prettier config, which jj-kit's own `prettier.config.ts` re-exports:
  - git hooks formatted as shell, and JSONC free of trailing commas;
  - Markdown wrapped at 80 columns, except changesets and changelogs;
  - `createZshConfig({ files })`, from `./zsh`, for repos with zsh scripts.
- Re-export it, or spread it and add to its `OVERRIDES` and `PLUGINS` for local
  settings:

  ```ts
  export { default } from "@jjloneman/jj-kit-prettier-config";
  ```

- Its [README](packages/prettier-config/README.md) has both usages and how to
  add overrides.

### [jj-kit-tsconfig](packages/tsconfig)

[![jj-kit-tsconfig on npm](https://img.shields.io/npm/v/@jjloneman/jj-kit-tsconfig?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-tsconfig)

- Shared `tsconfig` bases, split by how the code runs, which jj-kit's own
  configs extend:

| File           | Extend it for                                               |
| -------------- | ----------------------------------------------------------- |
| `node.json`    | Scripts, configs and actions Node runs under type stripping |
| `bundler.json` | Apps a bundler builds                                       |
| `lib.json`     | Published libraries, built to `dist/`                       |
| `base.json`    | Only the strict checks, with no module settings             |

- Its [README](packages/tsconfig/README.md) has what each sets and how to
  compose two.

### [jj-kit-vitest-config](packages/vitest-config)

[![jj-kit-vitest-config on npm](https://img.shields.io/npm/v/@jjloneman/jj-kit-vitest-config?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-vitest-config)

- A typed `createConfig` for a repo's `vitest.config.ts`, which jj-kit's own
  calls from source:

  ```ts
  import type { ViteUserConfig } from "vitest/config";

  import { createConfig } from "@jjloneman/jj-kit-vitest-config";

  const CONFIG: ViteUserConfig = createConfig({
    root: import.meta.dirname,
    sources: ["src/**/*.ts"],
    tests: ["src/**/*.test.ts"],
  });

  export default CONFIG;
  ```

- `vitest run --coverage` then fails below 100% coverage, with an untested file
  counting as 0%, and fails too when it measured no file at all.
- A file left out of coverage needs a reason beside it.
- Its [README](packages/vitest-config/README.md) has every option, workspaces,
  and how to cover a script.

### [jj-kit-git-hooks](packages/git-hooks)

[![jj-kit-git-hooks on npm](https://img.shields.io/npm/v/@jjloneman/jj-kit-git-hooks?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-git-hooks)

- The `jj-kit-commit-msg`, `jj-kit-pre-commit` and `jj-kit-pre-push` commands,
  which jj-kit's own `.githooks/` run from source, so each repo's hook is one
  line:

  ```sh
  #!/bin/sh
  exec pnpm exec jj-kit-pre-commit
  ```

- `jj-kit-commit-msg` stops a commit whose message doesn't follow
  `<type>(<scope>): <emoji> <subject>`, such as `feat(api): ✨ add a route`,
  with the type's own emoji and a lowercase subject; the repo's `package.json`
  can list its scopes and change its types.
- `jj-kit-pre-commit` runs ESLint `--fix` and Prettier `--write` on what's
  staged, and stages the fixes without sweeping in unstaged work; `--no-eslint`
  leaves ESLint out.
  - Staged OKF records get `okf check --fix` first, in a repo that keeps some,
    from the installed okf-tools or the file `--okf` names; `--no-okf` leaves it
    out.
- `jj-kit-pre-push` runs `pnpm typecheck`, and `pnpm test` too with `--test`.
- Its [README](packages/git-hooks/README.md) has the setup, how each kind of
  staged file is handled, and the known limits.

### [jj-kit-agents-conventions](packages/agents-conventions)

[![jj-kit-agents-conventions on npm](https://img.shields.io/npm/v/@jjloneman/jj-kit-agents-conventions?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-agents-conventions)

- The `jj-kit-agents-conventions` command, which writes the conventions all my
  repos share into `AGENTS.md`, between two marker comments, so agents read the
  same rules everywhere; with `--check` it fails when they're missing or out of
  date:

  ```json
  { "scripts": { "agents:conventions": "jj-kit-agents-conventions" } }
  ```

- A repo switches off a rule with a comment that gives the reason, such as
  `<!-- jj-kit-conventions:off issues/branches: branches follow the ticket -->`,
  and writes its own.
- An opt-in Renovate preset,
  `github>jjloneman/jj-kit//renovate/agents-conventions`, rewrites them in the
  PR that bumps the package.
- Its [README](packages/agents-conventions/README.md) has the setup, the
  comments' form and the exit codes.

### [jj-kit-agents-size](packages/agents-size)

[![jj-kit-agents-size on npm](https://img.shields.io/npm/v/@jjloneman/jj-kit-agents-size?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-agents-size)

- The `jj-kit-agents-size` command, which fails when `AGENTS.md` reaches 24,576
  bytes, so a repo notices before Codex stops reading it; jj-kit runs it from
  source as `pnpm agents:size`:

  ```json
  { "scripts": { "agents:size": "jj-kit-agents-size" } }
  ```

- `--budget <bytes>` and a path change the budget and the file; `--nested` also
  checks each chain of nested AGENTS.md files against Codex's 32 KiB.
- Its [README](packages/agents-size/README.md) has the setup, the options and
  the exit codes.

### [jj-kit-readme-badges](packages/readme-badges)

[![jj-kit-readme-badges on npm](https://img.shields.io/npm/v/@jjloneman/jj-kit-readme-badges?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-readme-badges)

- The `jj-kit-readme-badges` command, which writes a README's shields.io badge
  row from its `package.json`, between two marker lines, and with `--check`
  fails CI when the row no longer matches:

  ```sh
  pnpm exec jj-kit-readme-badges --check README.md packages/*/README.md
  ```

- A published package's README gets the package row, sorted by label; a private
  root's gets the repo row, in a fixed order; per-README facts, such as the OKF
  record a badge links to, live in that `package.json`'s `jj-kit.badges`, where
  either row can also ask for more badges, custom ones included.
- jj-kit runs it from source over its own READMEs, so every row here is
  generated, never edited by hand.
- Its [README](packages/readme-badges/README.md) has the setup, both sets and
  each setting.

### [jj-kit-doctor](packages/doctor)

[![jj-kit-doctor on npm](https://img.shields.io/npm/v/@jjloneman/jj-kit-doctor?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-doctor)

- The `jj-kit-doctor` command, which a repo runs on itself to list every piece
  of the kit as in use, outdated, missing, skipped or not applicable, with the
  next step for each and a link to its setup:

  ```sh
  pnpm dlx @jjloneman/jj-kit-doctor
  ```

- It changes no file; `--json` prints the report for a script or an agent, and
  `--private` marks the pieces that work in public repos only as not applicable.
- It also lists the default ignore rules the repo's `.gitignore` lacks, such as
  `.vscode/settings.json`, and the files that match one and are tracked anyway.
- It says whether the repo's `check` script runs each kit tool the repo uses,
  such as `eslint`, or `vitest` with coverage, and whether a repo that uses the
  kit's git hooks has a file for each, such as `.githooks/commit-msg`.
- `--check` fails when a piece the repo could use is missing, an ignore rule
  needs something, the `check` script isn't seen to run a tool or a git hook's
  file is missing, unless the repo's `package.json` lists it under `jj-kit.skip`
  with a reason, for a repo's own `check` script and CI.
- Its [README](packages/doctor/README.md) has the states, what it checks, the
  check and the exit codes.

### [jj-kit-zsh-lint](packages/zsh-lint)

[![jj-kit-zsh-lint on npm](https://img.shields.io/npm/v/@jjloneman/jj-kit-zsh-lint?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-zsh-lint)

- The `jj-kit-zsh-lint` command, which checks a repo's zsh for mistakes `zsh -n`
  lets through and for one consistent style, on macOS, with no Node:

  ```sh
  pnpm exec jj-kit-zsh-lint
  ```

- A `zsh-lint.config.zsh` says how each file is used, sets the limits, exempts
  old code until an issue removes it, and loads a repo's own rules.
- Its [README](packages/zsh-lint/README.md) has the setup, every rule and
  setting, and the exit codes.

### [create-jj-kit](packages/create)

[![create-jj-kit on npm](https://img.shields.io/npm/v/@jjloneman/create-jj-kit?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/create-jj-kit)

- The `pnpm create` command that starts a new repo with the whole kit in place,
  so its `pnpm check` passes before the first commit:

  ```sh
  pnpm create @jjloneman/jj-kit my-repo
  ```

- It asks whether the repo is public, holds code and is published to npm;
  `--github` also commits it, pushes it and sets it up on GitHub.
- If a run fails, the same command picks up where it stopped.
- Its [README](packages/create/README.md) has the options, what it writes and
  what it does on GitHub.

## 🎬 Actions

- Composite actions, referenced as `jjloneman/jj-kit/actions/<name>`.
- Each has its own version, `CHANGELOG.md` and `<name>@<version>` tag.
- `require-changeset`, `pack-release`, `owner-approval` and `pr-title` share
  code from `actions/lib`, which isn't an action; a release of it releases all
  four.
- **Pin each by full commit SHA, with its tag in a comment:**

  ```yaml
  - uses: jjloneman/jj-kit/actions/require-changeset@<sha> # require-changeset@<version>
  ```

- **Let Renovate update the pins** by extending the kit's preset,
  `github>jjloneman/jj-kit//renovate/actions`, since Renovate's built-in
  `github-actions` manager can't read them.
  - **A repo with a workflow lockfile**, `.github/workflows/actions.lock`, also
    extends the opt-in preset
    `github>jjloneman/jj-kit//renovate/actions-lockfile`, so a Renovate branch
    that bumps a kit pin regenerates the lockfile.
  - That preset needs a self-hosted Renovate whose admin config allows its
    commands; [Consuming the kit](docs/references/consuming.md#actions) gives
    the settings, under "A repo may lock its workflows too".
- **Run `setup` first**, after checking out the repo, so the others find pnpm,
  Node 26 and the workspace installed.
  - It installs only what the repo's lockfile lists, so the repo itself depends
    on `@changesets/cli` 3 or later, in its root's `dependencies` when the
    release job passes `install: root`.
- [Consuming the kit](docs/references/consuming.md) shows how to wire each one.

### [require-changeset](actions/require-changeset)

- Fails a PR that adds or edits no changeset, judged by
  `changeset status --output`, so an empty changeset passes.
- **Fails a changeset whose summary opens with a hand-written label**, in a repo
  whose `.changeset/config.json` names
  [jj-kit-changesets-changelog](#jj-kit-changesets-changelog) as its
  `changelog`, since that formatter adds the label itself.
  - A label is one or more gitmoji, bold text that ends in a colon, such as
    `**scope:**`, `**scope**:` or `**Breaking:**`, or gitmoji then such bold
    text.
  - The error names the changeset's file and the text to delete.
  - A repo on any other formatter, or one that wraps the kit's in a file of its
    own, isn't checked.
- **Skips, for a PR from the repo itself, never a fork:**
  - the version PR, `changeset-release/<base>` from a `version-pr-authors`
    login;
  - a branch matching `skip-branches`;
  - a Renovate PR that changes no versioned package's `dependencies`,
    `optionalDependencies`, `peerDependencies` or `engines`, `catalog:` entries
    included, and no other file a package ships.
- **A Renovate PR that does change them** needs a changeset that releases each
  package it ships.
  - Versioned is Changesets' own rule: a package with a name and version, not in
    the config's `ignore`, and public, or private while
    `privatePackages.version` is on.
  - A package ships a change when its dependencies, `engines`, entry points or
    `files` change, or a file it publishes changes: one
    `pnpm pack --dry-run --ignore-scripts --ignore-pnpmfile` lists in its
    folder.
  - Any other file in a versioned package, such as a build config or a file the
    PR deletes, needs a changeset, an empty one included.
  - A file outside every package's folder ships with the workspace package whose
    manifest lists it in `"jj-kit": { "ships": [...] }`, such as a reusable
    workflow under `.github/workflows/`; a change to a file whose claim the PR
    drops needs a changeset, and a change to the workflow lockfile alone ships
    nothing.
  - In a single-package repo, the root is judged the same way, except that it
    can't claim a file: a root `jj-kit.ships` fails the check.
- **Needs** a `pull_request` event, `contents: read`, a checkout with
  `fetch-depth: 0`, a Linux or macOS runner, and, for Renovate PRs, pnpm 10.26
  or later and `yq` v4, which GitHub's Ubuntu runners ship.

| Input                | Default               | What it does                                                                       |
| -------------------- | --------------------- | ---------------------------------------------------------------------------------- |
| `base`               | `github.base_ref`     | The branch to diff against, as `origin/<base>`                                     |
| `renovate-authors`   | `renovate[bot]`       | Newline-separated logins whose PRs from `renovate-branches` take the Renovate path |
| `renovate-branches`  | `renovate/**`         | Newline-separated globs of Renovate's branches, matching its `branchPrefix`        |
| `skip-branches`      | none                  | Newline-separated globs of head branches that skip the check                       |
| `version-pr-authors` | `github-actions[bot]` | Newline-separated logins whose `changeset-release/<base>` PR is the version PR     |

### [pack-release](actions/pack-release)

- Decides what a release run does, in a job **without write access**, since the
  build runs every dev dependency's code:
  - `version` while a releasing changeset is pending;
  - `publish` when `changeset publish-plan` lists a version npm or the git tags
    lack, even with empty changesets pending;
  - `none` when the plan is empty, so a docs-only merge builds nothing.
- **Holds back each version at `0.0.0`**, and each package that depends on one,
  with a notice naming them, so nothing is published or tagged before its first
  version PR; the rest still publish.
- **When publishing**, runs `build-script` if anything goes to npm, then uploads
  the checked plan and packs and uploads the release through
  `changesets/action/pack`.
  - It fails when something goes to npm and `build-script` is empty, rather than
    publish packages without their build output.
- **Needs** a job with no write permissions, a Linux or macOS runner, and
  `@changesets/cli` 3 or later.
- **Pass `cache: false` to `setup` in its job**, since it builds what's
  published (see [setup](#setup)).

| Input          | Default                            | What it does                                                                  |
| -------------- | ---------------------------------- | ----------------------------------------------------------------------------- |
| `build-script` | none, which fails a publish to npm | The command that builds before packing, or `true` when nothing needs building |

- **Outputs** `next`, and `pack-dir-artifact-id` when publishing, for
  `version-or-release`.

### [version-or-release](actions/version-or-release)

- Runs in the job after `pack-release`'s, only while its `next` isn't `none`:
  - `version` keeps the rolling version PR open through
    `changesets/action/version`, then labels and assigns it;
  - `publish` publishes the uploaded pack through `changesets/action/publish`,
    which also pushes the tags and creates the GitHub releases, and never reads
    the pending changesets, so empty ones left on `main` don't stop it.
- **Needs** a push to the release branch, `contents: write`,
  `pull-requests: write`, `id-token: write` for npm trusted publishing, and the
  label in the repo.
- **It checks first that `@changesets/cli` resolves from the repo root**, as
  Changesets' sub-actions resolve it, and fails naming `install: root` and the
  root's `dependencies` when it doesn't.
- **Pass `cache: false` to `setup` in its job**, which holds those permissions
  (see [setup](#setup)).
- **In a workspace, pass `install: root` too**, so the job installs only the
  root's `dependencies`.
  - Those must hold `@changesets/cli` 3 or later, every package
    `.changeset/config.json` loads, with what those import at runtime and their
    peers, and, unless the config sets `"format": false`, the formatter
    Changesets runs.
  - A single-package repo that publishes keeps the default, since its
    `dependencies` ship.
- With `GITHUB_TOKEN`, the repo turns on "Allow GitHub Actions to create and
  approve pull requests", and the version PR's CI run waits for an approval
  click (see
  [Which token opens the version PR](docs/decisions/version-pr-token.md)).

| Input                  | Default                               | What it does                                    |
| ---------------------- | ------------------------------------- | ----------------------------------------------- |
| `assignee`             | none                                  | The login to assign the version PR to           |
| `commit-message`       | `chore(release): 🚀 version packages` | The version PR's commit message                 |
| `github-token`         | required                              | The token that opens the PR and pushes tags     |
| `label`                | `🚀 release`                          | The label to add to the version PR              |
| `next`                 | required                              | `pack-release`'s `next`: `version` or `publish` |
| `pack-dir-artifact-id` | none                                  | `pack-release`'s artifact id, for `publish`     |
| `pr-title`             | `chore(release): 🚀 version packages` | The version PR's title                          |

- **Outputs** `pr-number`, `published` and `published-packages`, passed through
  from `changesets/action`'s sub-actions.

### [owner-approval](actions/owner-approval)

- Fails the version PR until a named approver approves its head commit with a
  review, so it can't merge, and publish, unapproved.
- **Gates a PR from `version-branch` in the repo itself**, whatever its base;
  every other PR passes with a notice, before any API call.
- **Passes only when the approver's latest review that approves, requests
  changes or was dismissed approves the PR's current head**, read from the API:
  - the approver is matched by user ID, since a login can be renamed and
    reassigned;
  - a comment neither grants nor revokes the approval, and another account's
    review never counts;
  - a new push needs a new approval, and a dismissal revokes one.
- **Fails closed** on a bad input, an API error or timeout, or an approver's
  review it can't read.
- **Needs** a `pull_request` or `pull_request_review` event,
  `pull-requests: read`, Node 26 on `PATH`, and a Linux or macOS runner; no
  checkout or install.

| Input            | Default                              | What it does                                              |
| ---------------- | ------------------------------------ | --------------------------------------------------------- |
| `approver-id`    | required                             | The user ID whose approval counts                         |
| `approver-login` | none                                 | The approver's login, for messages; none names them by ID |
| `token`          | `github.token`                       | The token that reads the PR and its reviews               |
| `version-branch` | `changeset-release/<default branch>` | The head branch of the PR it gates                        |

### [pr-title](actions/pr-title)

- Fails a PR whose title doesn't follow `<type>(<scope>): <emoji> <subject>`,
  since a squash merge makes the title the commit on the default branch.
- **The rules and settings are `jj-kit-commit-msg`'s**, from
  [jj-kit-git-hooks](packages/git-hooks/README.md#-jj-kit-commit-msg), so a repo
  sets its scopes and types once, in `package.json`; each problem is an
  annotation of its own.
- **Reads the title from the API**, so a rerun judges it as it is now.
- **A merge, `fixup!` or `Revert "…"` title fails too**, though the hook lets
  such a commit through: title a revert `revert(<scope>): ⏪️ …`.
- **Fails closed** on an API error or timeout, a setting it can't read, or a
  checkout that leaves out the root `package.json`.
- **Needs** a `pull_request` event with `edited` among its types,
  `contents: read`, `pull-requests: read`, a checkout, which may hold
  `package.json` alone, Node 26 on `PATH`, and a Linux or macOS runner; no
  install.

| Input          | Default        | What it does                                                                                    |
| -------------- | -------------- | ----------------------------------------------------------------------------------------------- |
| `skip-authors` | none           | Newline-separated logins whose PRs skip the check, for a bot whose titles can't follow the rule |
| `token`        | `github.token` | The token that reads the PR                                                                     |

### [setup](actions/setup)

- Installs pnpm, Node and the frozen-lockfile dependency tree: the prelude every
  CI job that runs a pnpm script shares.
- **pnpm's version comes from `packageManager`** in the root `package.json`, and
  its store is cached unless `cache` is `false`; the install still links
  `node_modules` from it.
- **Pass `cache: false` in a job with write permissions or `id-token: write`, or
  one that builds what's published**, such as both release jobs, so it never
  installs from a store another job saved.
  - It needs `setup` 0.2.0 or later; an older pin only warns about the unknown
    input and keeps the cache on.
  - A job that can request an OIDC token gets a warning while the cache is on.
- **Pass `install: root` in a job that runs only what the root's `dependencies`
  hold**, such as the job that versions or publishes, so it skips
  devDependencies and every workspace package.
  - It needs `setup` 0.2.0 or later; an older pin only warns about the unknown
    input and installs the whole workspace.
  - It needs `cache: false` too, or `setup` fails, since a store saved from it
    would hold only the root's `dependencies`.
- **Keep any extra setup**, such as a browser install, as a local step after
  this one.

  ```yaml
  - uses: actions/checkout@<sha> # v7.0.1
    with:
      persist-credentials: false

  - uses: jjloneman/jj-kit/actions/setup@<sha> # setup@<version>
  ```

| Input          | Default  | What it does                                                                          |
| -------------- | -------- | ------------------------------------------------------------------------------------- |
| `cache`        | `"true"` | Whether to restore and save the pnpm store cache; `false` in either release job       |
| `install`      | `all`    | `all` installs the whole workspace; `root`, only the root's `dependencies`            |
| `node-version` | `"26"`   | The Node to install; pass an older one only for a job that tests published code on it |

## 🔁 Reusable workflows

- **Each is a workflow a repo calls at job level**, from
  `.github/workflows/<name>.yml`, versioned by a private `workflows/<name>`
  package and tagged `<name>@<version>`, as the actions are.
- **Pin it by SHA with its tag in a comment**, as
  `jjloneman/jj-kit/.github/workflows/<name>.yml@<sha> # <name>@<version>`,
  which `jj-kit/pinned-uses` and the kit's Renovate preset read.
- **jj-kit's own workflow lockfile locks its steps** for every caller, so a
  caller needs no lockfile entry for them.

### [scorecard](.github/workflows/scorecard.yml)

- Runs OpenSSF Scorecard on the caller's repo, publishes its result to
  api.scorecard.dev for the README badge, and uploads the SARIF to code
  scanning.
- **For public repos only**, since api.scorecard.dev serves public repos only;
  it takes no inputs.
- **The caller holds the triggers**, `push` to the default branch and a weekly
  `schedule`, and grants the job `id-token: write` and `security-events: write`;
  [Consuming the kit](docs/references/consuming.md#scorecard) gives the whole
  caller.
- **Name the caller `scorecard.yml`**, since `jj-kit-readme-badges` shows the
  Scorecard badge only when that file exists.
  - A published package's row also needs `"scorecard": true` in its
    `package.json`'s `jj-kit.badges`.

## 📚 Design decisions

- **Why the kit works the way it does** is in
  [docs/decisions/](docs/decisions/index.md), one record per decision.
- **How it's built and consumed** is in
  [docs/references/](docs/references/index.md):
  - [Architecture](docs/references/architecture.md);
  - [Consuming the kit](docs/references/consuming.md).
- Both are
  [Open Knowledge Format](https://github.com/open-knowledge-format/open-knowledge-format/blob/527e81aff55992be21507e97004286789126f88c/SPEC.md)
  bundles: agents draft each record, CI checks it with `okf check`, and the
  owner signs it off, both from
  [okf-tools](https://github.com/jjloneman/okf-tools).

## 🛠️ Contributing

- Node 26 and pnpm 12 are required.
- [AGENTS.md](AGENTS.md) holds the full conventions.
- **Report a vulnerability privately**, as [SECURITY.md](SECURITY.md) says,
  never with its details in a public issue.

```sh
pnpm install
pnpm check
```

- **`pnpm check` runs every gate CI requires except `🦋 Changeset`,
  `🔖 Versions`, `🚀 Release install`, `🔒 Actions lockfile`, `🔍 Zsh changes`,
  `⏳ OKF drafts` and `🧹 Lint & format`'s `check-action-pins.sh`:**
  - it fixes lint and formatting;
  - then writes the shared conventions into `AGENTS.md` with
    `pnpm agents:conventions`, and checks its size with `pnpm agents:size`;
  - then runs the typecheck, the tests with coverage, `check-versions.test.sh`,
    `zsh-changes.test.sh`, the zsh linter's tests with `pnpm test:zsh`, which
    only macOS runs, the package checks, and the OKF checks, `pnpm okf:callers`
    and `pnpm okf:check`.
- **Every PR adds or edits a changeset**, and CI's `🦋 Changeset` job fails a PR
  without one:
  - `pnpm changeset` for a change a package ships;
  - `pnpm changeset --empty` for one that releases nothing.
  - A summary opens with no gitmoji or bold label, which the changelog adds from
    the PR's title; the job fails a summary that opens with one.
- Each package lives in `packages/<name>` with its own `package.json` and
  `tsconfig.json`, and each action in `actions/<name>` with a private
  `package.json`.
- Shared dependency versions, dev and runtime alike, live in
  `pnpm-workspace.yaml`'s `catalog`; reference them as `catalog:`.
- **A package that builds code has its own `tsdown.config.ts`.**
  - It defines a `lint:package` script,
    `pnpm build && publint && attw --pack --profile esm-only`, which CI's
    `📦 Package` job runs.
  - A JSON-only package, such as `jj-kit-tsconfig`, has no build config, and its
    `lint:package` runs publint alone. So does `jj-kit-zsh-lint`'s, which ships
    its zsh as written.
- Tests run as one Vitest workspace from the root, with a 100% coverage gate
  over `actions/*/src` and `packages/*/src`.
- JSON keys, `package.json` included, stay alphabetized at every level;
  `pnpm lint:fix` sorts them.
- Merging the rolling `chore(release): 🚀 version packages` PR publishes each
  bumped package and tags it, and each bumped action, `<name>@<version>`.
