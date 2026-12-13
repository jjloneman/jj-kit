# @jjloneman/jj-kit-agents-size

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
