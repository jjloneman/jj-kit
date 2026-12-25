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
- It only reads: it changes no file, and its one network call lists jj-kit's
  public git tags.
- With `--check` it fails when a piece the repo could use is missing, unless the
  repo lists it as left out on purpose, for a repo's own `check` script and CI.

## 📖 Table of contents

- [🚀 Run it](#-run-it)
- [🩺 What it prints](#-what-it-prints)
  - [The five states](#the-five-states)
  - [What it checks](#what-it-checks)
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
- **`--check`** exits 1 when a piece is missing, as [--check](#---check) says;
  it needs no `git` and makes no network call.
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

- **It looks up no versions**, so the same commit always gives the same result,
  offline too.
  - Its report says "version unknown" for each latest version, lists an outdated
    piece as in use, unless it's installed under its old name, and leaves the
    version out of a next step; the plain command has them.
  - What fails is the same with the versions known and without.
- **It works with `--json` and `--private`.**

### The skip list

- **A repo lists each piece it leaves out on purpose in its root
  `package.json`**, under `jj-kit.skip`, by the name the report prints, with the
  reason:

  ```json
  {
    "jj-kit": {
      "skip": {
        "@jjloneman/jj-kit-git-hooks": "this repo uses lefthook",
        "scorecard": "nothing to score yet"
      }
    }
  }
  ```

- **A skipped piece passes the check**, and the report lists it under Skipped
  with its reason, with or without `--check`.
- **Only the root's list is read**, so a repo with no `package.json` has none:
  it passes the check once it uses each piece that applies to it.
- **A private repo passes `--private`** for the pieces that work in public repos
  only, never a skip.

### What fails

- **A piece that's missing and not skipped.**
- **A skip with no reason:** a value that isn't text, or is empty or only
  whitespace.
- **A skip that doesn't apply**, so the list stays true:
  - of a piece the repo uses;
  - of a piece that's already not applicable, such as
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

- **The shape**, with one piece shown:

  ```json
  {
    "doctor": { "latest": "0.1.0", "version": "0.1.0" },
    "failures": [],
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

- `kind` is `package`, `action` or `workflow`, and `state` is `outdated`,
  `missing`, `in-use`, `skipped` or `not-applicable`.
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
| 1    | Under `--check` only: a piece is missing, or a skip is wrong, as [What fails](#what-fails) says                                                          |
| 2    | A bad argument, no repo here, a `package.json` or `pnpm-workspace.yaml` that can't be read, jj-kit itself, which runs its pieces from source, or a crash |

## 🧩 API

- `runDoctor({ argv, cwd, env, stderr, stdout })` runs the command and returns
  its exit code, with the types of its report beside it.
