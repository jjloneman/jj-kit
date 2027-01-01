# @jjloneman/create-jj-kit

<!-- jj-kit-badges:start -->

[![CI status on main](https://img.shields.io/github/actions/workflow/status/jjloneman/jj-kit/ci.yml?branch=main&label=CI&logo=githubactions&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml?query=branch%3Amain)
[![Test coverage, enforced at 100%](https://img.shields.io/badge/coverage-100%25-brightgreen?logo=vitest&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml?query=branch%3Amain)
[![npm downloads per month](https://img.shields.io/npm/dm/@jjloneman/create-jj-kit?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/create-jj-kit)
[![Source on GitHub](https://img.shields.io/badge/GitHub-jjloneman%2Fjj--kit-181717?logo=github&logoColor=white)](https://github.com/jjloneman/jj-kit/tree/main/packages/create)
[![Last published](https://img.shields.io/npm/last-update/@jjloneman/create-jj-kit?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/create-jj-kit)
[![License](https://img.shields.io/npm/l/@jjloneman/create-jj-kit?logo=opensourceinitiative&logoColor=white)](https://github.com/jjloneman/jj-kit/blob/main/LICENSE)
[![Node.js engine range](https://img.shields.io/node/v/@jjloneman/create-jj-kit?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![npm version](https://img.shields.io/npm/v/@jjloneman/create-jj-kit?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/create-jj-kit)
[![Design decisions in OKF](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2Fjjloneman%2Fjj-kit%2Fmain%2Fdocs%2Fdecisions%2Findex.md&search=okf_version%3A%20%22%28.%2A%29%22&replace=v%241&label=%F0%9F%93%9A%20OKF)](https://github.com/jjloneman/jj-kit/blob/main/docs/decisions/create.md)
[![pnpm version jj-kit uses](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2Fjjloneman%2Fjj-kit%2Fmain%2Fpackage.json&search=%22packageManager%22%3A%20%22pnpm%40%28%5B0-9%5D%2B%5C.%5B0-9%5D%2B%5C.%5B0-9%5D%2B%29&replace=%241&label=pnpm&color=F69220&logo=pnpm&logoColor=white)](https://pnpm.io/)
[![Provenance signed](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40jjloneman%2Fcreate-jj-kit%2Flatest&search=%22predicateType%22%3A%22https%3A%2F%2Fslsa%5C.dev%2Fprovenance%2Fv%5B0-9%5D%2B%22&replace=signed&label=provenance&color=brightgreen&logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/create-jj-kit)
[![Types bundled](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40jjloneman%2Fcreate-jj-kit%2Flatest&search=%22types%22%3A%22%5B%5E%22%5D%2B%5C.d%5C.%5Bcm%5D%3Fts%22&replace=bundled&label=types&logo=typescript&logoColor=white)](https://www.npmjs.com/package/@jjloneman/create-jj-kit)
[![Unpacked size](https://img.shields.io/npm/unpacked-size/@jjloneman/create-jj-kit?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/create-jj-kit)

<!-- jj-kit-badges:end -->

- The `pnpm create @jjloneman/jj-kit` command, which starts a new repo with the
  whole kit in place: `pnpm check` passes before the first commit, and
  `jj-kit-doctor` finds nothing missing.
- Part of [jj-kit](https://github.com/jjloneman/jj-kit), my shared repo kit. It
  starts my own repos: the account, the license's name and the release approver
  are mine.

## 📖 Table of contents

- [🌱 Start a repo](#-start-a-repo)
- [⚙️ Options](#️-options)
- [📄 What it writes](#-what-it-writes)
- [🐙 Setting up GitHub](#-setting-up-github)
- [🩹 When it fails](#-when-it-fails)
- [🧩 API](#-api)

## 🌱 Start a repo

- Needs Node 26 or later, pnpm and git.

```sh
pnpm create @jjloneman/jj-kit my-repo
```

- It asks whether the repo is public, holds code and is published to npm, writes
  the files into `my-repo/`, installs, and runs `pnpm check`.
- **The folder must be new or empty.** For a repo that's already there, run
  [`jj-kit-doctor`](https://github.com/jjloneman/jj-kit/tree/main/packages/doctor#readme),
  which says what it's missing.
- **If your pnpm settings hold back new releases**, exclude `@jjloneman/*` there
  too, or pnpm picks an older version of this command.

## ⚙️ Options

| Option                  | What it does                                                                                        |
| ----------------------- | --------------------------------------------------------------------------------------------------- |
| `<name>`                | The repo's name and its new folder; `.` is this folder, by its own name                             |
| `@scope/<name>`         | The same, for a package with a scope, which the folder and the repo drop                            |
| `--public`, `--private` | Whether anyone can read it on GitHub                                                                |
| `--code`, `--no-code`   | Whether it holds code; without, there's no ESLint, TypeScript or Vitest                             |
| `--npm`, `--no-npm`     | Whether it's published to npm, which needs code                                                     |
| `--github`              | Also commit, push and [set up GitHub](#-setting-up-github)                                          |
| `--no-install`          | Only write the files; `pnpm install` and `pnpm check` are then yours to run, so not with `--github` |
| `--help`, `-h`          | Print the usage                                                                                     |

- It asks for whatever isn't given. With no terminal, such as in a script, a
  missing answer is an error.

| Code | Means                                                    |
| ---- | -------------------------------------------------------- |
| 0    | The repo is ready                                        |
| 1    | Something failed; once it's fixed, run the same command  |
| 2    | A wrong argument, or one that contradicts an earlier run |

## 📄 What it writes

- **Every repo:** `package.json`, `pnpm-workspace.yaml`, the Prettier config,
  `.gitignore`, the git hooks, the Changesets config, `AGENTS.md`, `CLAUDE.md`,
  `README.md`, and workflows for CI, the PR title, the release and its approval.
- **With code:** the ESLint, TypeScript and Vitest configs, and a small example
  module with its test, to replace.
- **Published to npm:** a `tsdown` build, and a check of the package itself.
- **Public:** the badges, an MIT license, OpenSSF Scorecard and the ruleset that
  protects `main`.
- **The kit's pieces are at their newest releases**, and everything else at the
  version jj-kit itself runs.

## 🐙 Setting up GitHub

- **`--github` needs [`gh`](https://cli.github.com), signed in.** After the
  check passes, it:
  1. makes the first commit, through the repo's own hooks;
  2. makes the repo and the `origin` remote;
  3. pushes `main`;
  4. allows only squash merges, under the PR's title;
  5. lets the workflows open the version PR;
  6. adds the kit's labels, renaming GitHub's own where one matches;
  7. protects `main` with the ruleset, for a public repo.
- **It can be added later:** run the same command again with `--github`, in the
  same place.
- **It never takes over a repo.** One of that name is used only when it's empty,
  or already holds this first commit.

## 🩹 When it fails

- **Fix what it names, then run the same command again.** It picks up where it
  stopped:
  - files it has written are never written again, so your changes stay;
  - the install and the check run again until a commit holds `pnpm-lock.yaml`,
    and `--github` pushes no repo without one;
  - each GitHub step looks at what's there, and is skipped once it's done.
- **Nothing is undone or deleted** when a step fails.
- It remembers the answers in `.git/jj-kit-create.json`, so the flags can be
  left out the second time; a flag that says otherwise is an error.

## 🧩 API

- `runCreate({ argv, ask, cwd, readTags, run, stderr, stdout, year })` runs the
  command and resolves to its exit code. Everything it reads, runs and prints is
  passed in.
- [How a command starts a new repo with the whole kit](https://github.com/jjloneman/jj-kit/blob/main/docs/decisions/create.md)
  has the reasons.
