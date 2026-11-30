# @jjloneman/jj-kit-git-hooks

- The `jj-kit-pre-commit` and `jj-kit-pre-push` commands, so each repo's git
  hook is one line.
- Part of [jj-kit](https://github.com/jjloneman/jj-kit), my shared repo kit.

## 📖 Table of contents

- [📦 Install](#-install)
- [🔌 Setup](#-setup)
- [🪝 jj-kit-pre-commit](#-jj-kit-pre-commit)
- [🚀 jj-kit-pre-push](#-jj-kit-pre-push)
- [🧩 API](#-api)

## 📦 Install

- Node 26 or later and pnpm, with Prettier 3 installed in the repo root's
  `node_modules`, and ESLint 10 unless the hook passes `--no-eslint`.
- `jj-kit-pre-push` runs the repo's own `typecheck` script, and its `test`
  script with `--test`, so the repo defines them.
- macOS or Linux; Windows isn't supported, since the commands start `pnpm` and
  git without a shell.

```sh
pnpm add --save-dev --save-exact @jjloneman/jj-kit-git-hooks
```

## 🔌 Setup

- **Point git at the repo's `.githooks/`** from the `prepare` script, which
  `pnpm install` runs:

  ```json
  { "scripts": { "prepare": "git config core.hooksPath .githooks || true" } }
  ```

- **`.githooks/pre-commit`**, executable:

  ```sh
  #!/bin/sh
  exec pnpm exec jj-kit-pre-commit
  ```

- **`.githooks/pre-push`**, executable:

  ```sh
  #!/bin/sh
  exec pnpm exec jj-kit-pre-push "$@"
  ```

  - `"$@"` passes on git's `<remote> <url>`, which is how the command knows git
    ran it and reads the pushed refs.

## 🪝 jj-kit-pre-commit

- **Runs ESLint `--fix` and Prettier `--write` over the staged files**, each
  deciding what it owns from its own config, then stages their fixes.
  - A problem ESLint can't fix stops the commit, and so does a tool that fails
    to run.
  - `--no-eslint` runs Prettier alone, for a repo without ESLint.
- **A fully staged file is fixed on disk and re-staged**; a file the tools left
  alone keeps whatever was staged.
  - When a check fails, a tool crashes or a later git call fails, every fully
    staged file is put back byte for byte on disk, line endings included, and as
    it was in the index.
  - After a failed check, ESLint runs again without `--fix` over the files with
    errors, so the errors it shows point at the lines in the restored files.
  - A fixed file outside a sparse checkout's cone is re-staged with
    `git add --sparse`.
  - A file that vanishes during the run stays staged as it was, with a warning,
    rather than having its removal staged.
- **A partially staged file is checked from its staged copy**, so what's linted
  is what's committed.
  - So is a file with the skip-worktree or assume-unchanged bit, whose disk copy
    git doesn't compare; when that copy matches the staged one, as under
    `core.ignoreStat`, the fix goes on disk too.
  - A fix goes into the index alone, keeping the file's skip-worktree and
    assume-unchanged bits, and the unstaged changes stay on disk, unfixed; the
    command names each such file.
  - Each one costs its own ESLint start, about a second with typed lint.
- **A staged file with no regular file on disk is checked from the index by
  Prettier alone**, such as one deleted since or one outside a sparse checkout,
  since ESLint's typed lint needs the file on disk; the command names each one.
- **Symlinks and submodules are skipped**, and left as staged.
- **Any path is safe**: spaces, non-ASCII, a leading `-`, glob characters, or a
  name such as `:0:x`.
- **Known limits:**
  - a staged file over 2 GiB stops the commit, since Prettier can't read one
    even with `--ignore-unknown`;
  - a warning's line number is from ESLint's fixed text, before Prettier may
    reformat it;
  - a file you save while the hook runs is put back too, if a check then fails,
    since the hook can't tell your write from a tool's;
  - `git commit -- <path>` commits the fix, but git builds that commit from a
    temporary index, so the real index keeps the unfixed copy and shows it
    staged afterward;
  - typed lint of a partially staged file reads its imports from the disk, not
    the index;
  - a fix that undoes every change staged since HEAD leaves nothing new to
    commit, with a warning;
  - a file name that isn't valid UTF-8 can't be passed to git or the tools from
    Node, so on Linux such a file is skipped with a warning and committed
    unchecked;
  - a fully staged file whose `.gitattributes` converts line endings on
    checkout, such as `eol=crlf`, is left rewritten on disk with Prettier's line
    endings, since git sees no change to stage.

## 🚀 jj-kit-pre-push

- **Runs `pnpm typecheck`**, and `pnpm test` after it with `--test`.
- **It checks the working tree, not the pushed commits**, so it warns when
  tracked files have uncommitted changes, and when the push includes a commit
  other than HEAD, peeling an annotated tag to its commit first.
- **A push that only deletes refs skips the checks.**
  - It reads the pushed refs only when git ran it, with `<remote> <url>`; run by
    hand, it runs the checks.
- **git's `<remote> <url>` arguments are accepted and ignored**, so the hook
  file may pass `"$@"`.
- **The scripts run without the variables `git rev-parse --local-env-vars`
  lists**, such as `GIT_DIR` and the config from `git -c`, so a test suite that
  runs git in scratch repos can't reach the repo being pushed.

## 🧩 API

- `runPreCommit({ argv, cwd, env })` and
  `runPrePush({ argv, cwd, env, readRefs })` run the commands in-process and
  return their exit code, `runPrePush` as a promise: `0` to go ahead, `1` when a
  check failed and `2` for bad arguments.
  - `readRefs` returns the refs git wrote to stdin, and is called only when the
    arguments hold git's `<remote> <url>`.
