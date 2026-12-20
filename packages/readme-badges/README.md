# @jjloneman/jj-kit-readme-badges

<!-- jj-kit-badges:start -->

[![CI status on main](https://img.shields.io/github/actions/workflow/status/jjloneman/jj-kit/ci.yml?branch=main&label=CI&logo=githubactions&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml?query=branch%3Amain)
[![Test coverage, enforced at 100%](https://img.shields.io/badge/coverage-100%25-brightgreen?logo=vitest&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml?query=branch%3Amain)
[![npm downloads per month](https://img.shields.io/npm/dm/@jjloneman/jj-kit-readme-badges?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-readme-badges)
[![Source on GitHub](https://img.shields.io/badge/GitHub-jjloneman%2Fjj--kit-181717?logo=github&logoColor=white)](https://github.com/jjloneman/jj-kit/tree/main/packages/readme-badges)
[![Last published](https://img.shields.io/npm/last-update/@jjloneman/jj-kit-readme-badges?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-readme-badges)
[![License](https://img.shields.io/npm/l/@jjloneman/jj-kit-readme-badges?logo=opensourceinitiative&logoColor=white)](https://github.com/jjloneman/jj-kit/blob/main/LICENSE)
[![Node.js engine range](https://img.shields.io/node/v/@jjloneman/jj-kit-readme-badges?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![npm version](https://img.shields.io/npm/v/@jjloneman/jj-kit-readme-badges?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-readme-badges)
[![Design decisions in OKF](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2Fjjloneman%2Fjj-kit%2Fmain%2Fdocs%2Fdecisions%2Findex.md&search=okf_version%3A%20%22%28.%2A%29%22&replace=v%241&label=%F0%9F%93%9A%20OKF)](https://github.com/jjloneman/jj-kit/blob/main/docs/decisions/readme-badges.md)
[![Provenance signed](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40jjloneman%2Fjj-kit-readme-badges%2Flatest&search=%22predicateType%22%3A%22https%3A%2F%2Fslsa%5C.dev%2Fprovenance%2Fv%5B0-9%5D%2B%22&replace=signed&label=provenance&color=brightgreen&logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-readme-badges)
[![Types bundled](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40jjloneman%2Fjj-kit-readme-badges%2Flatest&search=%22types%22%3A%22%5B%5E%22%5D%2B%5C.d%5C.%5Bcm%5D%3Fts%22&replace=bundled&label=types&logo=typescript&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-readme-badges)
[![Unpacked size](https://img.shields.io/npm/unpacked-size/@jjloneman/jj-kit-readme-badges?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-readme-badges)

<!-- jj-kit-badges:end -->

- The `jj-kit-readme-badges` command, which writes a README's row of shields.io
  badges from its `package.json`, and with `--check` fails CI when the row no
  longer matches.
- Part of [jj-kit](https://github.com/jjloneman/jj-kit), my shared repo kit.

## 📖 Table of contents

- [📦 Install](#-install)
- [🔌 Setup](#-setup)
- [🏷️ The two sets](#️-the-two-sets)
  - [A published package's row](#a-published-packages-row)
  - [A repo's row](#a-repos-row)
- [⚙️ Settings](#️-settings)
  - [Custom badges](#custom-badges)
- [✅ --check](#---check)
- [🧩 API](#-api)

## 📦 Install

- Node 26 or later, in a public GitHub repo: shields.io reads neither a private
  repo's GitHub API nor its `raw.githubusercontent.com` files, so most badges
  would show errors there.

```sh
pnpm add --save-dev --save-exact @jjloneman/jj-kit-readme-badges
```

## 🔌 Setup

- **Run it over each README**, after the formatter in the script that fixes
  files, and with `--check` in CI:

  ```json
  {
    "scripts": {
      "badges": "jj-kit-readme-badges README.md packages/*/README.md",
      "badges:check": "jj-kit-readme-badges --check README.md packages/*/README.md"
    }
  }
  ```

- **The row goes between two marker lines**, each with a blank line between it
  and the row, the one shape Prettier leaves as it is:

  ```md
  # my-package

  <!-- jj-kit-badges:start -->

  [![CI status on main](https://img.shields.io/…)](https://github.com/…)

  <!-- jj-kit-badges:end -->
  ```

  - The first run puts them right under the `#` title, replacing a run of `[![`
    lines there whose image is on `img.shields.io`, so a hand-written row
    becomes the generated one.
  - A badge there that the kit doesn't make is replaced too, so put it in
    `jj-kit.badges.custom` before the first run.
  - A run with no shields.io badge, such as a logo alone, stays below the row.
  - A run that mixes shields.io badges with another image link, such as GitHub's
    own `badge.svg` or a logo on a badge's line, fails the first run instead, so
    nothing is lost: put the two markers by hand where the row goes.
  - The rest of the README is never touched, its line endings included.

- **It reads only local files, never the network**:
  - the README's own `package.json`, with `publishConfig`'s `exports` and
    `types` laid over it in a pnpm repo, as `pnpm pack` does;
  - the repo root's `package.json` and `pnpm-workspace.yaml`, the root being the
    nearest folder above the README holding `.git` or `pnpm-workspace.yaml`;
  - the files the badges point to, such as `.github/workflows/ci.yml`.
- **`repository` must be a GitHub URL**, as a string or `{ "url": … }`, such as
  `git+https://github.com/<owner>/<repo>.git`.
- **Options are for facts about the whole repo:**
  - `--branch <name>`: the default branch, `main` unless given: any name git
    allows with a letter or digit, no line break, no space at either end, and no
    `]`, `<`, `{`, backtick or `$$`, which could break the row;
  - `--workflow <file>`: the CI workflow under `.github/workflows/`, `ci.yml`
    unless given.
  - Give the same options to the write and the `--check`, or they disagree.

## 🏷️ The two sets

- **A `private` manifest gets the repo row, any other the package row**, unless
  `jj-kit.badges.set` says otherwise.
  - A single-package repo's root README is also its npm page, so it gets the
    package row.
- **A badge appears only when what it reads exists**, so none reads "not found"
  for a reason the repo could see.
  - A badge a setting asks for fails the command instead, naming what's missing.
  - The command can't see two things: whether the repo has a GitHub release yet,
    and whether a custom badge resolves.

### A published package's row

- **Sorted by label, ignoring case and a leading emoji:**

| Label               | Shows                                                 | Appears when                                |
| ------------------- | ----------------------------------------------------- | ------------------------------------------- |
| `CI`                | the workflow's status on the branch                   | the workflow exists                         |
| `CodeQL`            | `codeql.yml`'s status on the branch                   | `jj-kit.badges.codeql` is `true`            |
| `coverage`          | the gate `jj-kit.badges.coverage` states              | that's set                                  |
| `dependencies`      | how many runtime dependencies the package has         | `jj-kit.badges.dependencies` is `true`      |
| `downloads`         | npm downloads a month                                 | not `private`                               |
| `GitHub`            | `<owner>/<repo>`, linking to the README's folder      | always                                      |
| `last commit`       | the time since the last commit to the README's folder | `jj-kit.badges.lastCommit` is `true`        |
| `last updated`      | the time since the latest publish                     | not `private`                               |
| `license`           | the published license, linking to `LICENSE`           | not `private`, with `license` and `LICENSE` |
| `node`              | the `engines.node` range                              | not `private`, with `engines.node`          |
| `npm`               | the latest version                                    | not `private`                               |
| `📚 OKF`            | the bundle's OKF version, linking to the record       | `jj-kit.badges.okf` is set                  |
| `OpenSSF Scorecard` | the score `scorecard.yml` publishes                   | `jj-kit.badges.scorecard` is `true`         |
| `peer <Tool>`       | each peer's range                                     | not `private`, for each peer not `optional` |
| `pnpm`              | the root `packageManager`'s pnpm version              | `jj-kit.badges.pnpm` is `true`              |
| `Prettier`          | the catalog's `prettier`, else the root's             | `jj-kit.badges.prettier` is `true`          |
| `provenance`        | `signed` while the latest version has provenance      | not `private`                               |
| `release`           | the repo's latest GitHub release                      | `jj-kit.badges.release` is `true`           |
| `stars`             | the repo's GitHub stars                               | `jj-kit.badges.stars` is `true`             |
| `types`             | `bundled` while the latest version ships its types    | not `private`, with a `types` key           |
| `TypeScript`        | the catalog's `typescript`, else the root's           | `jj-kit.badges.typescript` is `true`        |
| `unpacked size`     | the tarball's unpacked size                           | not `private`                               |
| `VS Code`           | the `engines.vscode` range                            | `jj-kit.badges.vscode` is `true`            |
| your own            | whatever its `image` draws                            | an entry in `jj-kit.badges.custom`          |

- **`peer <Tool>`** names ESLint, Prettier, TypeScript, Changesets and Vitest
  with their logos and sites; any other peer gets its npm name and npm page.
- **`types`** needs a `types` key, top-level or an `exports` condition, naming a
  `.d.ts`, `.d.mts` or `.d.cts` file, since the badge reads that key from npm.
- **An unpublished package's npm badges read "not found"** until its first
  publish.

### A repo's row

- **In this fixed order**, repo-level badges before the toolchain:

| Label               | Shows                                                 | Appears when                                      |
| ------------------- | ----------------------------------------------------- | ------------------------------------------------- |
| `CI`                | the workflow's status on the branch                   | the workflow exists                               |
| `CodeQL`            | `codeql.yml`'s status on the branch                   | `jj-kit.badges.codeql` is `true`                  |
| `license`           | GitHub's reading of `LICENSE`                         | `license` and a `LICENSE` file                    |
| `OpenSSF Scorecard` | the score `scorecard.yml` publishes                   | `.github/workflows/scorecard.yml` exists          |
| `release`           | the repo's latest GitHub release                      | `jj-kit.badges.release` is `true`                 |
| `stars`             | the repo's GitHub stars                               | `jj-kit.badges.stars` is `true`                   |
| `last commit`       | the time since the last commit to the README's folder | `jj-kit.badges.lastCommit` is `true`              |
| `dependencies`      | how many runtime dependencies the package has         | `jj-kit.badges.dependencies` is `true`            |
| `node`              | the `engines.node` range                              | `engines.node`                                    |
| `pnpm`              | the root `packageManager`'s pnpm version              | `packageManager` pins pnpm                        |
| `TypeScript`        | the catalog's `typescript`, else the root's           | a `typescript` catalog entry or dev dependency    |
| `VS Code`           | the `engines.vscode` range                            | `jj-kit.badges.vscode` is `true`                  |
| `lint`              | ESLint                                                | an `eslint` dev dependency                        |
| `Prettier`          | the catalog's `prettier`, else the root's             | `jj-kit.badges.prettier` is `true`                |
| `tests`             | Vitest                                                | a `vitest` dev dependency                         |
| your own            | whatever its `image` draws                            | an entry in `jj-kit.badges.custom`, in list order |

- **`pnpm`, `Prettier` and `TypeScript` read the file live from the branch**, in
  either row, so they move with each bump; the command runs each pattern over
  the local file first and fails when it misses, such as for a quoted version, a
  range or a trailing comment.
  - The catalog entry must sit in `catalog:` with a two-space indent, written as
    a plain `MAJOR.MINOR.PATCH`.
  - `VS Code` reads its range live too, from the README's own `package.json`.

## ⚙️ Settings

- **Per-README facts and choices the files can't give live in that README's own
  `package.json`**, under `jj-kit.badges`, so one run over several READMEs needs
  no per-file options:

  ```json
  {
    "jj-kit": {
      "badges": {
        "codeql": true,
        "coverage": 100,
        "dependencies": true,
        "lastCommit": true,
        "okf": "docs/decisions/my-package.md",
        "okfLabel": "📚 decisions",
        "pnpm": true,
        "prettier": true,
        "release": true,
        "scorecard": true,
        "stars": true,
        "typescript": true
      }
    }
  }
  ```

  - `codeql`: `true` to show CodeQL's status; it needs
    `.github/workflows/codeql.yml`.
    - GitHub's default CodeQL setup has no such file, so show it with a
      [custom badge](#custom-badges) instead.
  - `coverage`: the coverage gate in percent, for a static `coverage` badge;
    state it only where a gate in CI enforces it.
  - `custom`: a list of [badges the kit doesn't make](#custom-badges).
  - `dependencies`: `true` to count the package's `dependencies` and
    `optionalDependencies`, a name in both once; green at 0, blue otherwise.
    - The count is written into the row, so adding or dropping one fails
      `--check` until the row is rewritten.
  - `lastCommit`: `true` to show the time since the last commit to the README's
    folder, the whole repo for a README at the root.
    - It fails in a folder whose name shields.io's badge refuses, such as one
      with a space or an accented letter, and on a branch with a `#` in its
      name.
  - `okf`: the repo-relative path of the OKF record behind the package's design;
    its folder is the bundle whose `index.md` the badge reads, and must be one
    of the `bundles` in the root's `okf.config.json`, or else in its
    `package.json`'s `okf` key, when that's set.
    - The bundle's own `index.md` works too, to link to every record.
    - Write it with `/`; a backslash is an error on every system.
  - `okfLabel`: that badge's whole label, emoji included, `📚 OKF` unless given,
    such as for a README that already has a badge by that name; the badge sorts
    by it.
    - It needs `okf`, a letter or a digit, no line breaks or control characters,
      and no space at either end.
  - `pnpm`: `true` when the package's commands run pnpm.
  - `prettier`: `true` to show the Prettier version the repo formats with; it
    needs a `prettier` catalog entry or root dev dependency.
  - `release`: `true` to show the repo's latest GitHub release, on a README at
    the repo's root only.
    - It reads "no releases or repo not found" until the first release.
    - In a monorepo, it shows whichever package released last.
  - `scorecard`: `true` to show the repo's `OpenSSF Scorecard` badge, such as
    for a repo that is its one package; it needs
    `.github/workflows/scorecard.yml`.
  - `set`: `"package"` or `"repo"`, when the default from `private` is wrong.
  - `stars`: `true` to show the repo's GitHub stars.
  - `typescript`: `true` to show the `TypeScript` version the repo builds with;
    it needs a `typescript` catalog entry or root dev dependency, and never
    reads a package's own.
  - `vscode`: `true` to show the `engines.vscode` range in the README's own
    `package.json`, which it needs.

- **Either row takes `codeql`, `custom`, `dependencies`, `lastCommit`,
  `prettier`, `release`, `stars` and `vscode`.**
- **Only the package row takes `coverage`, `okf`, `okfLabel`, `pnpm`,
  `scorecard` and `typescript`**; the repo row shows its `OpenSSF Scorecard`,
  `pnpm` and `TypeScript` badges without them.
- An unknown setting or a wrong value is an error naming it.

### Custom badges

- **`jj-kit.badges.custom` lists badges the kit doesn't make**, each with all
  four of these fields:

  ```json
  {
    "jj-kit": {
      "badges": {
        "custom": [
          {
            "alt": "CodeQL status",
            "image": "https://img.shields.io/github/actions/workflow/status/my-org/my-repo/github-code-scanning%2Fcodeql?branch=main&label=CodeQL&logo=github&logoColor=white",
            "label": "CodeQL",
            "link": "https://github.com/my-org/my-repo/actions/workflows/github-code-scanning/codeql"
          }
        ]
      }
    }
  }
  ```

  - `alt`: the image's alt text, by `okfLabel`'s rules, with no `[`, `]`, `<`,
    `^`, `{`, `\`, backtick or `$$`, which could break the row.
  - `image`: a URL that starts with `https://img.shields.io/`, with no `#`, and
    no `%00`, since GitHub's renderer, which npmjs.com uses too, drops an image
    whose URL holds one.
  - `label`: the text the package row sorts it by, by `okfLabel`'s rules; the
    text the badge shows comes from `image`.
  - `link`: a URL that starts with `https://`.

- **Percent-encode anything in a URL but letters, digits and
  `-._~:/?@!$&'()*+,=`**; the command encodes the parentheses itself.
- **The package row sorts them in by label**, after the kit's own badge when two
  share one; the repo row puts them last, in list order.
- **The command never checks that one resolves**, so open the README on GitHub
  once after adding one.
  - npmjs.com shows it the same way, since it renders READMEs through GitHub,
    but only once you publish a version whose README holds it.
- With Prettier's `proseWrap: "always"` and a `printWidth` of 87 or more, two
  very short custom badges could join on one line, which `--check` would then
  report.

## ✅ --check

- **Prints each README whose row differs**, with the row it holds and the row it
  would get, and changes nothing.
- **Exits** `0` when every row matches, `1` when one differs, and `2` on an
  error, such as a README with no `#` title, markers other than one pair in
  order, or a `package.json` with no GitHub `repository`.
- Without `--check`, it computes every README before writing any, so an error
  leaves every file as it was, and exits `0` or `2`.

## 🧩 API

- `runReadmeBadges({ argv, cwd, stderr, stdout })` runs the command in-process
  and returns its exit code, printing through the two functions it's given.
