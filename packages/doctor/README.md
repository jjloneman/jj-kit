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
- With `--check` it fails when a piece the repo could use is missing or an
  ignore rule needs something, unless the repo lists it as left out on purpose,
  for a repo's own `check` script and CI.

## 📖 Table of contents

- [🚀 Run it](#-run-it)
- [🩺 What it prints](#-what-it-prints)
  - [The five states](#the-five-states)
  - [What it checks](#what-it-checks)
- [🙈 Ignore rules](#-ignore-rules)
  - [The rules](#the-rules)
  - [How a rule is judged](#how-a-rule-is-judged)
  - [A tracked file](#a-tracked-file)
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
- **`--check`** exits 1 when a piece is missing or an ignore rule needs
  something, as [--check](#---check) says; it makes no network call.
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
- **Not whether a piece is set up well**, nor GitHub settings, nor the kit's
  Renovate presets, which may live in another repo's config.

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
  - A new default ignore rule does the same as a new piece.

- **It needs `git`**, to ask what the repo ignores and tracks.
- **It looks up no versions**, so the same commit always gives the same result,
  offline too.
  - Its report says "version unknown" for each latest version, lists an outdated
    piece as in use, unless it's installed under its old name, and leaves the
    version out of a next step; the plain command has them.
  - What fails is the same with the versions known and without.
- **It works with `--json` and `--private`.**

### The skip list

- **A repo lists each piece and ignore rule it leaves out on purpose in its root
  `package.json`**, under `jj-kit.skip`, by the name the report prints, with the
  reason:

  ```json
  {
    "jj-kit": {
      "skip": {
        ".vscode/settings.json": "this fork shares its settings",
        "@jjloneman/jj-kit-git-hooks": "this repo uses lefthook",
        "scorecard": "nothing to score yet"
      }
    }
  }
  ```

- **A skipped piece passes the check**, and the report lists it under Skipped
  with its reason, with or without `--check`.
- **A skipped ignore rule passes too**, whether the rule is missing, a file is
  tracked, or both.
- **Only the root's list is read**, so a repo with no `package.json` has none:
  it passes the check once it uses each piece and keeps each rule that applies
  to it.
- **A private repo passes `--private`** for the pieces that work in public repos
  only, never a skip.

### What fails

- **A piece that's missing and not skipped.**
- **An ignore rule the repo lacks, or a tracked file that matches one**, when
  the rule isn't skipped.
- **Git not answering about the ignore rules** in a git repo.
- **A skip with no reason:** a value that isn't text, or is empty or only
  whitespace.
- **A skip that doesn't apply**, so the list stays true:
  - of a piece the repo uses, or an ignore rule with nothing to fix;
  - of a piece or rule that's already not applicable, such as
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

- **The shape**, with one piece and one ignore rule shown:

  ```json
  {
    "doctor": { "latest": "0.1.0", "version": "0.1.0" },
    "failures": [
      ".vscode/settings.json is not ignored; take its steps, or list it in package.json's jj-kit.skip with a reason"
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

| Code | Means                                                                                                                                                    |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | The report was printed: whatever it found without `--check`, and with nothing failing under it                                                           |
| 1    | Under `--check` only: a piece is missing, an ignore rule needs something or can't be checked, or a skip is wrong, as [What fails](#what-fails) says      |
| 2    | A bad argument, no repo here, a `package.json` or `pnpm-workspace.yaml` that can't be read, jj-kit itself, which runs its pieces from source, or a crash |

## 🧩 API

- `runDoctor({ argv, cwd, env, stderr, stdout })` runs the command and returns
  its exit code, with the types of its report beside it.
