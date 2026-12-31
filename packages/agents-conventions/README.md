# @jjloneman/jj-kit-agents-conventions

<!-- jj-kit-badges:start -->

[![CI status on main](https://img.shields.io/github/actions/workflow/status/jjloneman/jj-kit/ci.yml?branch=main&label=CI&logo=githubactions&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml?query=branch%3Amain)
[![Test coverage, enforced at 100%](https://img.shields.io/badge/coverage-100%25-brightgreen?logo=vitest&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml?query=branch%3Amain)
[![npm downloads per month](https://img.shields.io/npm/dm/@jjloneman/jj-kit-agents-conventions?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-agents-conventions)
[![Source on GitHub](https://img.shields.io/badge/GitHub-jjloneman%2Fjj--kit-181717?logo=github&logoColor=white)](https://github.com/jjloneman/jj-kit/tree/main/packages/agents-conventions)
[![Last published](https://img.shields.io/npm/last-update/@jjloneman/jj-kit-agents-conventions?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-agents-conventions)
[![License](https://img.shields.io/npm/l/@jjloneman/jj-kit-agents-conventions?logo=opensourceinitiative&logoColor=white)](https://github.com/jjloneman/jj-kit/blob/main/LICENSE)
[![Node.js engine range](https://img.shields.io/node/v/@jjloneman/jj-kit-agents-conventions?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![npm version](https://img.shields.io/npm/v/@jjloneman/jj-kit-agents-conventions?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-agents-conventions)
[![Design decisions in OKF](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2Fjjloneman%2Fjj-kit%2Fmain%2Fdocs%2Fdecisions%2Findex.md&search=okf_version%3A%20%22%28.%2A%29%22&replace=v%241&label=%F0%9F%93%9A%20OKF)](https://github.com/jjloneman/jj-kit/blob/main/docs/decisions/agents-conventions.md)
[![Provenance signed](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40jjloneman%2Fjj-kit-agents-conventions%2Flatest&search=%22predicateType%22%3A%22https%3A%2F%2Fslsa%5C.dev%2Fprovenance%2Fv%5B0-9%5D%2B%22&replace=signed&label=provenance&color=brightgreen&logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-agents-conventions)
[![Types bundled](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40jjloneman%2Fjj-kit-agents-conventions%2Flatest&search=%22types%22%3A%22%5B%5E%22%5D%2B%5C.d%5C.%5Bcm%5D%3Fts%22&replace=bundled&label=types&logo=typescript&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-agents-conventions)
[![Unpacked size](https://img.shields.io/npm/unpacked-size/@jjloneman/jj-kit-agents-conventions?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-agents-conventions)

<!-- jj-kit-badges:end -->

- The `jj-kit-agents-conventions` command, which writes the conventions all my
  repos share into `AGENTS.md`, and with `--check` fails when they're missing or
  out of date.
- Part of [jj-kit](https://github.com/jjloneman/jj-kit), my shared repo kit.

## 📖 Table of contents

- [📦 Install](#-install)
- [🔌 Setup](#-setup)
- [🤝 jj-kit-agents-conventions](#-jj-kit-agents-conventions)
- [🔕 Switching off a rule](#-switching-off-a-rule)
- [🔁 Updating with Renovate](#-updating-with-renovate)
- [🧩 API](#-api)

## 📦 Install

- Node 26 or later; it has no dependencies of its own.

```sh
pnpm add --save-dev --save-exact @jjloneman/jj-kit-agents-conventions
```

## 🔌 Setup

- **Name it in two scripts**, and run the writer in the repo's combined check,
  after formatting and before `agents:size`:

  ```json
  {
    "scripts": {
      "agents:conventions": "jj-kit-agents-conventions",
      "agents:conventions:check": "jj-kit-agents-conventions --check",
      "check": "pnpm lint && pnpm format && pnpm agents:conventions && pnpm test"
    }
  }
  ```

- **Run `pnpm agents:conventions` once**, then delete each rule of the repo's
  own that the block repeats.
- In a GitHub Actions workflow, right after the format check:

  ```yaml
  - run: pnpm format:check
  - run: pnpm agents:conventions:check
  ```

- **The repo's Prettier must wrap Markdown at 80 columns**, as
  `@jjloneman/jj-kit-prettier-config` does, or it rewraps the block and the
  check fails.

## 🤝 jj-kit-agents-conventions

```text
jj-kit-agents-conventions [--check | --list] [<file>]
```

- **`<file>`** is the file to write, `AGENTS.md` in the folder it runs in by
  default, which is the repo root when it runs as a `package.json` script. It
  must exist.
- **It writes between two marker comments**, `<!-- jj-kit-conventions:start -->`
  and `<!-- jj-kit-conventions:end -->`, and leaves every byte outside them as
  it was.
  - The first run adds them at the end of the file, above its link definitions;
    the block may then be moved, markers and all.
  - The block is about 3 KB, in the file's own line endings.
- **`--check`** writes nothing, and fails when the block is missing or differs,
  showing the first line that does.
- **`--list`** prints each section's and rule's name, with its text.
- **Exit codes:**
  - `0`: the block is current, or was written; it lists each rule the file
    switches off, with its reason;
  - `1`: `--check` found the block missing or different;
  - `2`: a bad argument, a file that's missing or isn't UTF-8, a comment of the
    kit's that's misspelled, misplaced or never closed.

## 🔕 Switching off a rule

- **Add a comment on a line of its own, outside the block**, best right above
  the repo's own rule:

  ```md
  <!-- jj-kit-conventions:off issues/branches: branches follow the ticket here -->

  - **Branches are named after the ticket**, such as `T-12-fix-login`.
  ```

- **A section's name alone**, as in `off testing: <reason>`, switches off all of
  it, heading included.
- **The reason is required**, and a name that `--list` doesn't print is an
  error.
- **The comment may wrap anywhere**, with any indent:

  ```md
  <!-- jj-kit-conventions:off
       issues/branches:
       branches follow
       the ticket here -->
  ```

- It may be indented, but after other text on its line, a bullet's or a quote's
  marker included, it's an error.
- **To show one without using it, put it alone in a code span**, with nothing
  between it and the backticks. One on a line of its own counts in a code fence
  too.
- Then run the command again, to take the rule out of the block.

## 🔁 Updating with Renovate

- The check fails on a PR that bumps this package until the block is rewritten,
  so the kit has an opt-in Renovate preset that does it:

  ```json
  { "extends": ["github>jjloneman/jj-kit//renovate/agents-conventions"] }
  ```

- It needs a pnpm repo with `AGENTS.md` at its root, a self-hosted Renovate that
  allows its two commands, and no group rule of the repo's own that takes the
  package in;
  [Consuming the kit](https://github.com/jjloneman/jj-kit/blob/main/docs/references/consuming.md#jj-kit-agents-conventions)
  gives the settings.
- Without it, run `pnpm agents:conventions` on the PR's branch.

## 🧩 API

- `runAgentsConventions({ argv, cwd, stderr, stdout })` runs the command
  in-process and returns its exit code; `stderr` and `stdout` each take one
  message, without its last newline.
- `SECTIONS` is the shared rules, each section with its `heading`, `name` and
  `rules`, and each rule with its `name` and its wrapped `lines`.
- `START_MARKER` and `END_MARKER` are the two marker comments.
