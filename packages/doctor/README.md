# @jjloneman/jj-kit-doctor

<!-- jj-kit-badges:start -->

[![CI status on main](https://img.shields.io/github/actions/workflow/status/jjloneman/jj-kit/ci.yml?branch=main&label=CI&logo=githubactions&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml?query=branch%3Amain)
[![Test coverage, enforced at 100%](https://img.shields.io/badge/coverage-100%25-brightgreen?logo=vitest&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml?query=branch%3Amain)
[![npm downloads per month](https://img.shields.io/npm/dm/@jjloneman/jj-kit-doctor?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-doctor)
[![Source on GitHub](https://img.shields.io/badge/GitHub-jjloneman%2Fjj--kit-181717?logo=github&logoColor=white)](https://github.com/jjloneman/jj-kit/tree/main/packages/doctor)
[![Last published](https://img.shields.io/npm/last-update/@jjloneman/jj-kit-doctor?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-doctor)
[![License](https://img.shields.io/npm/l/@jjloneman/jj-kit-doctor?logo=opensourceinitiative&logoColor=white)](https://github.com/jjloneman/jj-kit/blob/main/LICENSE)
[![Node.js engine range](https://img.shields.io/node/v/@jjloneman/jj-kit-doctor?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![npm version](https://img.shields.io/npm/v/@jjloneman/jj-kit-doctor?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-doctor)
[![Design decisions in OKF](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2Fjjloneman%2Fjj-kit%2Fmain%2Fdocs%2Fdecisions%2Findex.md&search=okf_version%3A%20%22%28.%2A%29%22&replace=v%241&label=%F0%9F%93%9A%20OKF)](https://github.com/jjloneman/jj-kit/blob/main/docs/decisions/doctor.md)
[![Provenance signed](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40jjloneman%2Fjj-kit-doctor%2Flatest&search=%22predicateType%22%3A%22https%3A%2F%2Fslsa%5C.dev%2Fprovenance%2Fv%5B0-9%5D%2B%22&replace=signed&label=provenance&color=brightgreen&logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-doctor)
[![Types bundled](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40jjloneman%2Fjj-kit-doctor%2Flatest&search=%22types%22%3A%22%5B%5E%22%5D%2B%5C.d%5C.%5Bcm%5D%3Fts%22&replace=bundled&label=types&logo=typescript&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-doctor)
[![Unpacked size](https://img.shields.io/npm/unpacked-size/@jjloneman/jj-kit-doctor?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-doctor)

<!-- jj-kit-badges:end -->

- The `jj-kit-doctor` command, which a repo runs on itself to see which pieces
  of [jj-kit](https://github.com/jjloneman/jj-kit) it uses, which are outdated
  or missing, and the next step for each.
- It also lists the default ignore rules the repo lacks, such as
  `.vscode/settings.json`, and the files that match one and are tracked anyway.
- It only reads: it changes no file of the repo's, and its one network call
  lists jj-kit's public git tags.
- It also says whether the repo's `check` script runs each kit tool the repo
  uses, such as `eslint`, or `vitest` with coverage, and whether a repo that
  uses the kit's git hooks has a file for each, such as `.githooks/commit-msg`.
- With `--check` it fails when a piece the repo could use is missing, an ignore
  rule needs something, the `check` script isn't seen to run a tool or a git
  hook's file is missing, unless the repo lists it as left out on purpose, for a
  repo's own `check` script and CI.

## 📖 Table of contents

- [🚀 Run it](#-run-it)
- [🩺 What it prints](#-what-it-prints)
  - [The five states](#the-five-states)
  - [What it checks](#what-it-checks)
- [🙈 Ignore rules](#-ignore-rules)
  - [The rules](#the-rules)
  - [How a rule is judged](#how-a-rule-is-judged)
  - [A tracked file](#a-tracked-file)
- [🚦 Check script](#-check-script)
  - [The gates](#the-gates)
  - [How the script is read](#how-the-script-is-read)
- [🪝 Git hooks](#-git-hooks)
  - [The hooks](#the-hooks)
  - [How a hook is judged](#how-a-hook-is-judged)
- [✅ --check](#---check)
  - [The skip list](#the-skip-list)
  - [What fails](#what-fails)
- [🤖 --json](#---json)
- [🔢 Exit codes](#-exit-codes)
- [🧩 API](#-api)

## 🚀 Run it

- **Run it from anywhere in the repo**, with Node 26 or later and `git` on
  `PATH`; nothing needs installing first:

  ```sh
  pnpm dlx @jjloneman/jj-kit-doctor
  ```

- **`--private`** marks the pieces that work in public repos only as not
  applicable; without it, they're marked "public repos only".
- **`--json`** prints the report as JSON.
- **`--check`** exits 1 when a piece is missing, an ignore rule needs something,
  the `check` script isn't seen to run a gate or a git hook's file is missing,
  as [--check](#---check) says; it makes no network call.
- **A repo whose `pnpm-workspace.yaml` sets `minimumReleaseAge`** refuses a kit
  release for its first days, this command's included, until it
  [excludes `@jjloneman/*`](https://github.com/jjloneman/jj-kit/blob/main/docs/references/consuming.md#dependency-moratorium).

## 🩺 What it prints

- **One row for each package, action and reusable workflow the kit ships**,
  grouped by state, such as this part of a report:

  ```text
  my-repo: 1 outdated, 1 missing, 9 in use, 1 skipped, 2 not applicable

  Outdated
    setup                                   0.1.0 -> 0.2.0
      in .github/workflows/ci.yml:12, 0.1.0
      uses: jjloneman/jj-kit/actions/setup@<sha> # setup@0.2.0
      https://github.com/jjloneman/jj-kit/blob/main/docs/references/consuming.md#setup

  Missing
    @jjloneman/jj-kit-prettier-config       0.1.2
      may replace prettier.config.ts
      pnpm add --save-dev --save-exact @jjloneman/jj-kit-prettier-config@0.1.2
      https://github.com/jjloneman/jj-kit/blob/main/docs/references/consuming.md#jj-kit-prettier-config
  ```

- **Under a piece**, as far as each applies:
  - each place that uses it, when it's outdated or its pin needs a look;
  - the repo's own files it may replace, such as a copied script;
  - another piece it needs a newer version of, which to update first;
  - the next step, ready to paste;
  - its section of the kit's setup guide, which has the rest of the setup.
- **The first line names the command's own version**, and says when a newer one
  is out, since a new kit piece is known only to a newer version.

### The five states

| State          | Means                                                               |
| -------------- | ------------------------------------------------------------------- |
| Outdated       | The repo uses it somewhere below its latest version or its old name |
| Missing        | The repo could use it and doesn't, and hasn't said why              |
| In use         | The repo uses it, at its latest version or one that can't be read   |
| Skipped        | The repo leaves it out on purpose, and the row gives its reason     |
| Not applicable | The repo has no use for it, and the row says why                    |

### What it checks

- **Packages:** every `package.json` in the workspace, its `catalog:` versions
  and `npm:` aliases included; a range counts as its lowest version.
- **Actions and reusable workflows:** every `uses:` in `.github/workflows/`,
  `.github/actions/`, a `workflow-templates/` folder and any `action.yml`.
  - It skips any other folder whose name starts with a dot, so it misses a few
    files the kit's Renovate preset updates, such as a nested project's own
    `.github/workflows/`.
  - The version is the one the pin's comment names, as `# setup@0.2.0`, or with
    none the release its commit is.
  - A pin whose commit isn't its comment's version, or whose form the preset
    can't update, such as `@main`, gets the right pin as its next step.
- **The latest versions:** jj-kit's git tags, from one
  `git ls-remote --tags https://github.com/jjloneman/jj-kit`, run with git's own
  config, prompts and logins off.
  - Without `git` or a network it says so after at most 10 seconds, and reports
    the rest.
  - `--check` skips this lookup.
- **Of a piece's setup, only whether the `check` script runs it and whether its
  git hooks have their files**, as [Check script](#-check-script) and
  [Git hooks](#-git-hooks) say; not its config, nor GitHub settings, nor the
  kit's Renovate presets, which may live in another repo's config.

## 🙈 Ignore rules

- **A part of the report's own lists each default ignore rule** that needs
  something or is skipped, and counts the rest:

  ```text
  Ignore rules: 1 to fix, 1 skipped, 6 in place, 1 not applicable; take each step from the repo's root
    .vscode/settings.json  not ignored, and tracked
      add this line to .gitignore: .vscode/settings.json
      back up .vscode/settings.json first: moving between commits across this change can delete it, and so can pulling it in another clone
      git rm --cached -- .vscode/settings.json
    *.log                  skipped: sample logs the docs show
  ```

### The rules

| Rule                          | Asked for in                                                                                        |
| ----------------------------- | --------------------------------------------------------------------------------------------------- |
| `.claude/settings.local.json` | Every repo                                                                                          |
| `.claude/worktrees/`          | Every repo                                                                                          |
| `.DS_Store`                   | Every repo                                                                                          |
| `.eslintcache`                | A package that depends on `eslint` or `@jjloneman/jj-kit-eslint-config`                             |
| `.vscode/settings.json`       | Every repo                                                                                          |
| `*.log`                       | A repo with a `package.json`                                                                        |
| `coverage/`                   | A package that depends on `@vitest/coverage-istanbul`, `@vitest/coverage-v8`, `c8`, `jest` or `nyc` |
| `dist/`                       | A package that depends on `astro`, `parcel`, `tsdown`, `tsup`, `unbuild`, `vite` or `webpack`       |
| `node_modules/`               | Each folder with a workspace `package.json`                                                         |

- **A rule asked for in a package is looked for beside its `package.json`
  only**, so a `dist` folder elsewhere, such as a test fixture's, isn't flagged.
  - Where the repo tracks files in such a folder, the steps add the rule once
    for each package that lacks it, such as `/packages/a/dist/`, so git still
    sees new files elsewhere.
- **A build with `tsc` alone isn't asked for `dist/`**, since where it writes
  depends on its config.
- **`.vscode/settings.json` and the `.claude/` rules are the root's only**, and
  the rest of `.vscode/` may be shared on purpose.

### How a rule is judged

- **It asks `git`, so a wider rule counts**, such as `.vscode/`, and a later
  `!settings.json` that lets the file back in doesn't.
  - The steps remove a line that names only the rule's own file or folder, as
    that one does, and add the rule too when nothing ignores the file without
    it.
  - They keep a line that lets in more, such as `!.vscode/*.json`, or one that
    also lets in another tracked file, and put the rule right below it, so
    nothing else changes.
  - A line's number is the one it has when the report is made. Another rule's
    steps can move it, so go by the line itself.
- **`.DS_Store` and `*.log` are asked about in every folder the repo tracks
  files in**, since a `.gitignore` that ignores everything and lets folders back
  in, such as `/*` then `!/src/`, doesn't ignore them there.
  - A folder let back in on purpose passes: one whose `!` line names the file,
    such as `!fixtures/*.log`, or one let in after the rule's own line, such as
    `*.log` then `!fixtures/**`.
  - For any other, the report names the folder and the line that lets it in, and
    gives no line to add, since a `*.log` in the wrong place would also ignore
    logs let in on purpose. Put one after that line, for that folder, such as
    `/src/**/*.log`, then name any to keep, such as `!/src/samples/*.log`.
  - A tracked log in such a folder still passes when a line that isn't for every
    file there lets it in, such as `!/src/demo.*`; one for every file has `*`,
    `**` or `*.*` as its whole last part, such as `!/src/**`.
  - They're asked about once the rule holds at the root, so a repo that lacks it
    there may need a second run.
- **Only the repo's `.gitignore` files count**, never `.git/info/exclude`, the
  machine's own ignore list, or a folder's own `.gitignore` that is itself
  ignored and untracked, none of which other clones have.
  - To leave those out, it copies the `.gitignore` files other clones get into
    an empty git repo in the system's temporary folder, asks there, and removes
    it.
- **A package in a submodule isn't looked at**, since the submodule has its own
  rules.
- **When git is missing, hangs or refuses the folder**, every rule is unknown,
  and `--check` fails; a folder that isn't a git repo has no rules to fail.

### A tracked file

- **An ignore rule does nothing for a file git already tracks**, so the step is
  `git rm --cached`, which keeps the local copy.
- **Back a settings file up first:** checking out or rebasing across the commit
  that untracks it can delete the local copy, and other clones can lose theirs
  when they pull it.
- **A file the repo lets back in on purpose passes**, such as one
  `!fixtures/*.log` names, and so does a submodule `.gitmodules` declares.
  - So does a tracked `.gitignore` over such a file, in a folder a rule names,
    since its lines may be what keeps the file.
  - When the rule is still missing, the steps add it at the top of `.gitignore`,
    where the `!` lines already in the file still win.
  - For a folder's rule they give every line that takes, since git lets nothing
    back in under an ignored folder. To keep `dist/types/a.d.ts`, they are:

    ```gitignore
    /dist/*
    !/dist/types/
    /dist/types/*
    ```

  - When a line to remove, such as `!dist/**`, is also what lets in the file's
    folder, the steps put lines like these in its place; below a line they keep,
    they go after the rule.

## 🚦 Check script

- **A part of the report's own says whether the root `package.json`'s `check`
  script runs each gate**, a kit tool the repo uses, lists each one that needs
  something or is skipped, and counts the rest:

  ```text
  Check script: 1 to fix, 1 skipped, 3 in place, 1 not applicable
    check/coverage  the check script isn't seen to run vitest --coverage
      add && pnpm run test:coverage to package.json's check script
    check/lint      skipped: scripts/lint.zsh runs it
  ```

### The gates

| Gate                       | Asked for when the repo uses           | In place when `check` runs  |
| -------------------------- | -------------------------------------- | --------------------------- |
| `check/lint`               | `@jjloneman/jj-kit-eslint-config`      | `eslint`                    |
| `check/typecheck`          | `@jjloneman/jj-kit-tsconfig`           | `tsc`                       |
| `check/coverage`           | `@jjloneman/jj-kit-vitest-config`      | `vitest --coverage`         |
| `check/format`             | `@jjloneman/jj-kit-prettier-config`    | `prettier`                  |
| `check/agents-conventions` | `@jjloneman/jj-kit-agents-conventions` | `jj-kit-agents-conventions` |
| `check/agents-size`        | `@jjloneman/jj-kit-agents-size`        | `jj-kit-agents-size`        |
| `check/badges`             | `@jjloneman/jj-kit-readme-badges`      | `jj-kit-readme-badges`      |
| `check/zsh-lint`           | `@jjloneman/jj-kit-zsh-lint`           | `jj-kit-zsh-lint`           |

- **A piece the repo lacks has no gate**: it's already missing, or skipped with
  its own reason.
- **The step names the repo's own script that runs the gate**, the one with the
  fewest other commands, or with none a command to add. It never names a script
  that may watch, such as `vitest` with no `run`, or one with a part it can't
  follow.
- **With no `check` script**, each gate that applies needs one. A repo that
  calls it something else adds `"check": "pnpm verify"`.

### How the script is read

- **It reads the script and never runs it**, and counts a gate only when it can
  tell that the gate runs and that its failure fails `check`.
- **It follows:**
  - commands joined by `&&` alone, with quotes, escapes and `NAME=value` in
    front;
  - `pnpm <script>` and `pnpm run <script>`, into that script;
  - `pnpm exec <program>`, and `pnpm <program>` where no script has that name.
- **It counts nothing from what it can't follow, and the report names it:**
  - a script that holds anything else, such as `;`, `|`, `||`, brackets, a
    redirect or an unquoted `$`;
  - a script that runs one of the shell's own commands that change the rest of
    it, such as `cd`, `exit` or `eval`, or whose program isn't a plain name,
    such as `!`;
  - a `pnpm` call with a flag before the name, such as `pnpm -r lint`.
- **It doesn't look inside a script file**, such as `zsh scripts/lint.zsh`, or a
  runner, such as `concurrently`: skip the gate, with that as its reason.
- **It can't follow a test for macOS around `jj-kit-zsh-lint`**, such as
  `if [ "$(uname)" = Darwin ]`: skip `check/zsh-lint`, with that as its reason.
- **It counts a tool that runs but checks nothing**, such as `eslint --version`.
- **It doesn't see a gate in a `pre` or `post` script.**

## 🪝 Git hooks

- **A part of the report's own says whether the repo has a file for each git
  hook** `@jjloneman/jj-kit-git-hooks` ships a command for, lists each one that
  needs something or is skipped, and counts the rest:

  ```text
  Git hooks: 1 to fix, 1 skipped, 1 in place; take each step from the repo's root
    hooks/commit-msg  .githooks/commit-msg is missing
      mkdir -p .githooks && printf '#!/bin/sh\nexec pnpm exec jj-kit-commit-msg "$@"\n' > .githooks/commit-msg && chmod +x .githooks/commit-msg
    hooks/pre-push    skipped: CI typechecks each push
  ```

### The hooks

| Hook               | In place when git can run | The kit's command   |
| ------------------ | ------------------------- | ------------------- |
| `hooks/pre-commit` | `.githooks/pre-commit`    | `jj-kit-pre-commit` |
| `hooks/commit-msg` | `.githooks/commit-msg`    | `jj-kit-commit-msg` |
| `hooks/pre-push`   | `.githooks/pre-push`      | `jj-kit-pre-push`   |

- **A repo that doesn't use the package has no hooks to fix**: the package is
  already missing, or skipped with its own reason.
- **`hooks/pre-push` is asked for only when the root `package.json` has a
  `typecheck` script**, since that's what its command runs.
- **`jj-kit-commit-msg` needs 0.5.0 or later of the package**, so on an older
  one the first step is to raise it, also for a file that already names the
  command.
  - Only a version written out in full, such as `0.4.0` or `^0.4.0`, can count
    as too old; any other form, such as `latest`, `workspace:*` or `0.4.x`,
    counts as new enough.
- **The step leaves ESLint out of `.githooks/pre-commit`**, with `--no-eslint`,
  in a repo whose root `package.json` doesn't depend on `eslint`.
- **Both go by the root `package.json`, not a workspace member's**, since a hook
  runs at the root: with the package only in a member, the first step is to add
  it to the root.

### How a hook is judged

- **Any file you may execute counts, whatever it runs**, so a hand-written hook
  passes; the one exception is a command the package is too old for.
  - One that doesn't name the kit's command is listed under "may replace" on the
    package's row, as a file the package may take the place of.
- **A file git would skip doesn't count**: one that isn't executable, a folder,
  or a link that leads nowhere.
- **It looks in `.githooks/` only**, in the working folder: skip each hook that
  runs from somewhere else, such as lefthook, with that as its reason.
  - It doesn't check that `core.hooksPath` points there, which is a setting of
    each clone's, nor that git tracks the file.

## ✅ --check

- **`jj-kit-doctor --check` prints the report and exits 1 when anything fails
  the check**, so a repo that never took a piece, or never heard of a new one,
  stops being green.
- **Run it from a pinned dev dependency, in the repo's `check` script**, on Node
  26 or later:

  ```sh
  pnpm add --save-dev --save-exact @jjloneman/jj-kit-doctor
  ```

  ```json
  {
    "scripts": {
      "check": "pnpm lint && pnpm kit:check",
      "kit:check": "jj-kit-doctor --check"
    }
  }
  ```

  - **Don't name the script `doctor`**: `pnpm doctor` runs pnpm's own command of
    that name instead, which exits 0.
  - Add `--workspace-root` to the install in a workspace, and `--private` to the
    script in a private repo.
  - **A new kit piece then fails only the Renovate PR that bumps this package**,
    where the repo sets the piece up or skips it; through `pnpm dlx`, which runs
    the latest version, it would fail `main` the day the piece ships.
  - A repo that groups its npm updates gets that bump inside the group's PR,
    which a new piece then holds back; a Renovate rule of its own for
    `@jjloneman/jj-kit-doctor` keeps it apart.
  - A new default ignore rule, gate or git hook does the same as a new piece.

- **It needs `git`**, to ask what the repo ignores and tracks.
- **It looks up no versions**, so the same commit always gives the same result,
  offline too.
  - Its report says "version unknown" for each latest version, lists an outdated
    piece as in use, unless it's installed under its old name, and leaves the
    version out of a next step; the plain command has them.
  - What fails is the same with the versions known and without.
- **It works with `--json` and `--private`.**

### The skip list

- **A repo lists each piece, ignore rule, gate and git hook it leaves out on
  purpose in its root `package.json`**, under `jj-kit.skip`, by the name the
  report prints, with the reason:

  ```json
  {
    "jj-kit": {
      "skip": {
        ".vscode/settings.json": "this fork shares its settings",
        "@jjloneman/jj-kit-tsconfig": "this repo extends a framework's config",
        "check/lint": "scripts/lint.zsh runs it",
        "hooks/pre-push": "CI typechecks each push",
        "scorecard": "nothing to score yet"
      }
    }
  }
  ```

- **A skipped piece passes the check**, and the report lists it under Skipped
  with its reason, with or without `--check`.
- **A skipped ignore rule passes too**, whether the rule is missing, a file is
  tracked, or both.
- **A skipped gate passes too**, whether `check` doesn't run it or runs it where
  the command can't see.
- **A skipped git hook passes too**, whether the repo has no such hook or runs
  it from another folder.
- **Only the root's list is read**, so a repo with no root `package.json` has
  none: it passes the check once it uses each piece, keeps each rule, runs each
  gate and has each hook that applies to it.
- **A private repo passes `--private`** for the pieces that work in public repos
  only, never a skip.

### What fails

- **A piece that's missing and not skipped.**
- **An ignore rule the repo lacks, or a tracked file that matches one**, when
  the rule isn't skipped.
- **Git not answering about the ignore rules** in a git repo.
- **A gate the `check` script isn't seen to run**, when the repo uses its piece
  and doesn't skip the gate.
- **A git hook with no file, one git would skip, or one that names a command the
  package is too old for**, when the repo uses the hooks package and doesn't
  skip the hook.
- **A skip with no reason:** a value that isn't text, or is empty or only
  whitespace.
- **A skip that doesn't apply**, so the list stays true:
  - of a piece the repo uses, an ignore rule with nothing to fix, a gate `check`
    already runs, or a git hook the repo already has;
  - of a piece, rule, gate or hook that's already not applicable, such as
    `@jjloneman/jj-kit-tsconfig` in a repo with no TypeScript;
  - of a name this version doesn't know, such as a typo or a package's short
    name.
- **A `jj-kit` or `jj-kit.skip` in the root `package.json` that isn't an
  object**, and a `jj-kit.skip` in a workspace member's, which is never read.
- **Never** an outdated piece, which Renovate updates, a pin that needs a look,
  or a file that can't be read, which stays a warning on standard error.
- **Each failure is listed under `Fails --check`** at the report's end, and in
  `--json`'s `failures`.

## 🤖 --json

- **The shape**, with one piece, one ignore rule, one gate and one git hook
  shown:

  ```json
  {
    "doctor": { "latest": "0.1.0", "version": "0.1.0" },
    "failures": [
      ".vscode/settings.json is not ignored; take its steps, or list it in package.json's jj-kit.skip with a reason",
      "check/lint: the check script isn't seen to run eslint; add && pnpm run lint to package.json's check script, or list check/lint in package.json's jj-kit.skip with a reason",
      "hooks/commit-msg: .githooks/commit-msg isn't executable, so git skips it; take its steps, or list hooks/commit-msg in package.json's jj-kit.skip with a reason"
    ],
    "gates": [
      {
        "name": "check/lint",
        "next": ["add && pnpm run lint to package.json's check script"],
        "reason": "the check script isn't seen to run eslint",
        "state": "to-fix"
      }
    ],
    "hooks": [
      {
        "name": "hooks/commit-msg",
        "next": ["chmod +x .githooks/commit-msg"],
        "reason": ".githooks/commit-msg isn't executable, so git skips it",
        "state": "to-fix"
      }
    ],
    "ignores": [
      {
        "name": ".vscode/settings.json",
        "next": ["add this line to .gitignore: .vscode/settings.json"],
        "reason": "not ignored",
        "state": "to-fix",
        "tracked": []
      }
    ],
    "ignoresKnown": true,
    "kit": "jjloneman/jj-kit",
    "latestKnown": true,
    "notes": [
      "Each step is only the first; its link has the rest, such as what to delete."
    ],
    "pieces": [
      {
        "copies": [".github/actions/setup/action.yml"],
        "docs": "https://github.com/jjloneman/jj-kit/blob/main/docs/references/consuming.md#setup",
        "kind": "action",
        "latest": "0.2.0",
        "name": "setup",
        "next": "uses: jjloneman/jj-kit/actions/setup@<sha> # setup@0.2.0",
        "places": [
          {
            "file": ".github/workflows/ci.yml",
            "line": 12,
            "shaMatches": true,
            "updatable": true,
            "version": "0.1.0"
          }
        ],
        "publicOnly": false,
        "reason": null,
        "state": "outdated",
        "version": "0.1.0"
      }
    ],
    "problems": []
  }
  ```

- `kind` is `package`, `action` or `workflow`, and a piece's `state` is
  `outdated`, `missing`, `in-use`, `skipped` or `not-applicable`.
- `gates` has one entry for each gate, whose `state` is `to-fix`, `skipped`,
  `in-place` or `not-applicable`; `next` is what to change.
- `hooks` has one entry for each git hook, with the same states; `next` is its
  steps in order.
- `ignores` has one entry for each default rule, whose `state` is `to-fix`,
  `skipped`, `in-place`, `not-applicable` or `unknown`; `next` is its steps in
  order, and `tracked` the tracked files that match it.
- `ignoresKnown` is `false` when git didn't answer or this isn't a git repo.
- `failures` are what fails `--check`, one message each, listed with or without
  it; a skipped piece's `reason` is the repo's own.
- Under `--check`, `latestKnown` is `false` and each `latest` is `null`.
- `copies` are the files the piece may replace, and `version` is the oldest in
  `places`.
- `null` means unknown, or that it doesn't apply, such as a package's `line`.
- `problems` are the files it couldn't read, which it also names on standard
  error.

## 🔢 Exit codes

| Code | Means                                                                                                                                                                                                             |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | The report was printed: whatever it found without `--check`, and with nothing failing under it                                                                                                                    |
| 1    | Under `--check` only: a piece is missing, an ignore rule needs something or can't be checked, `check` isn't seen to run a gate, a git hook needs something, or a skip is wrong, as [What fails](#what-fails) says |
| 2    | A bad argument, no repo here, a `package.json` or `pnpm-workspace.yaml` that can't be read, jj-kit itself, which runs its pieces from source, or a crash                                                          |

## 🧩 API

- `runDoctor({ argv, cwd, env, stderr, stdout })` runs the command and returns
  its exit code, with the types of its report beside it.
- `fetchTags({ env })` reads every release of the kit's from its git tags, or
  says why it can't, and `sortVersions(versions)` sorts some from oldest to
  newest.
- `IGNORE_RULES` is the list of default ignore rules the command checks for.
