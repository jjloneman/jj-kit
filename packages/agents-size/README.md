# @jjloneman/jj-kit-agents-size

<!-- jj-kit-badges:start -->

[![CI status on main](https://img.shields.io/github/actions/workflow/status/jjloneman/jj-kit/ci.yml?branch=main&label=CI&logo=githubactions&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml?query=branch%3Amain)
[![Test coverage, enforced at 100%](https://img.shields.io/badge/coverage-100%25-brightgreen?logo=vitest&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml?query=branch%3Amain)
[![npm downloads per month](https://img.shields.io/npm/dm/@jjloneman/jj-kit-agents-size?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-agents-size)
[![Source on GitHub](https://img.shields.io/badge/GitHub-jjloneman%2Fjj--kit-181717?logo=github&logoColor=white)](https://github.com/jjloneman/jj-kit/tree/main/packages/agents-size)
[![Last published](https://img.shields.io/npm/last-update/@jjloneman/jj-kit-agents-size?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-agents-size)
[![License](https://img.shields.io/npm/l/@jjloneman/jj-kit-agents-size?logo=opensourceinitiative&logoColor=white)](https://github.com/jjloneman/jj-kit/blob/main/LICENSE)
[![Node.js engine range](https://img.shields.io/node/v/@jjloneman/jj-kit-agents-size?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![npm version](https://img.shields.io/npm/v/@jjloneman/jj-kit-agents-size?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-agents-size)
[![Design decisions in OKF](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2Fjjloneman%2Fjj-kit%2Fmain%2Fdocs%2Fdecisions%2Findex.md&search=okf_version%3A%20%22%28.%2A%29%22&replace=v%241&label=%F0%9F%93%9A%20OKF)](https://github.com/jjloneman/jj-kit/blob/main/docs/decisions/agents-size-package.md)
[![Provenance signed](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40jjloneman%2Fjj-kit-agents-size%2Flatest&search=%22predicateType%22%3A%22https%3A%2F%2Fslsa%5C.dev%2Fprovenance%2Fv%5B0-9%5D%2B%22&replace=signed&label=provenance&color=brightgreen&logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-agents-size)
[![Types bundled](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40jjloneman%2Fjj-kit-agents-size%2Flatest&search=%22types%22%3A%22%5B%5E%22%5D%2B%5C.d%5C.%5Bcm%5D%3Fts%22&replace=bundled&label=types&logo=typescript&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-agents-size)
[![Unpacked size](https://img.shields.io/npm/unpacked-size/@jjloneman/jj-kit-agents-size?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-agents-size)

<!-- jj-kit-badges:end -->

- The `jj-kit-agents-size` command, which fails when `AGENTS.md` reaches its
  byte budget, so a repo notices before Codex silently stops reading it.
- Part of [jj-kit](https://github.com/jjloneman/jj-kit), my shared repo kit.

## 📖 Table of contents

- [📦 Install](#-install)
- [🔌 Setup](#-setup)
- [📏 jj-kit-agents-size](#-jj-kit-agents-size)
- [🧩 API](#-api)

## 📦 Install

- Node 26 or later; it has no dependencies of its own.

```sh
pnpm add --save-dev --save-exact @jjloneman/jj-kit-agents-size
```

## 🔌 Setup

- **Name it in a script**, then run that script after formatting, in the repo's
  combined check and in CI, so it measures the file as Prettier wraps it:

  ```json
  {
    "scripts": {
      "agents:size": "jj-kit-agents-size",
      "check": "pnpm lint && pnpm format && pnpm agents:size && pnpm test"
    }
  }
  ```

- In a GitHub Actions workflow, right after the format check:

  ```yaml
  - run: pnpm format:check
  - run: pnpm agents:size
  ```

## 📏 jj-kit-agents-size

```text
jj-kit-agents-size [--budget <bytes>] [<file>]
```

- **`<file>`** is the file to measure, `AGENTS.md` in the folder it runs in by
  default, which is the repo root when it runs as a `package.json` script.
- **`--budget <bytes>`** is the size it must stay under, a positive whole
  number, 24,576 (24 KiB) by default.
  - Codex stops reading AGENTS.md files once they reach 32 KiB combined, its
    default `project_doc_max_bytes`, so 24 KiB leaves 8 KiB for nested ones.
- **It counts bytes**, not characters, so each emoji counts as the bytes UTF-8
  gives it, and a checkout that turns line endings into CRLF counts two bytes a
  line.
- **Exit codes:**
  - `0`: under the budget; it prints the size and the room left;
  - `1`: at or over the budget, or the file is missing, isn't a file, or can't
    be read;
  - `2`: bad arguments, with the usage line.
- **Under GitHub Actions** (`GITHUB_ACTIONS=true`), a failure is an `::error`
  annotation on the file, named as given, so give a path relative to the repo
  root; elsewhere it goes to stderr. Usage errors always go to stderr.
- It checks one file: it doesn't add up nested AGENTS.md files.

## 🧩 API

- `runAgentsSize({ argv, cwd, env, stderr, stdout })` runs the command
  in-process and returns its exit code; `stderr` and `stdout` each take one
  line, without its newline.
- `DEFAULT_BUDGET_BYTES` is the default budget, `24576`.
