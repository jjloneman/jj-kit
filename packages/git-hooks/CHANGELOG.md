# @jjloneman/jj-kit-git-hooks

## 0.5.1

### Patch Changes

- 🔧 **git-hooks:** Each command the hooks run now reads its input from a temp file, or `/dev/null` when it has none, rather than a pipe, so a commit or push can't hang on a command waiting for the end of its input, as `jj-kit-commit-msg` once did. When the temp folder can't be written, the input still goes through a pipe. (cd68fc7)
- 🔧 **git-hooks:** The README's `prepare` line now has each git worktree run its own hooks, those the Claude desktop app makes included, which ran the main checkout's. Replace the old line in your `package.json`, then run `pnpm run prepare` once in each worktree that's already installed. (aae76c4)

## 0.5.0

### Minor Changes

- ✨ **git-hooks:** Commit messages are checked against `<type>(<scope>): <emoji> <subject>`: the type's own emoji, a scope, a lowercase subject, and a body of `-` bullets. The new `jj-kit-commit-msg` command does it from a repo's `commit-msg` hook, and the new `pr-title` action does it for a PR's title. A repo lists its scopes, and changes the types, under `jj-kit.commits` in its `package.json`. `jj-kit-doctor` lists `pr-title` too, so `--check` fails until a repo adds it or skips it. (ff959b9)

### Patch Changes

- 🔧 **git-hooks:** Run ESLint's fix and Prettier a second time over the files Prettier changed, so a statement Prettier wraps gets the blank lines `@stylistic/padding-line-between-statements` asks for in the same commit. A commit now stops on an error ESLint reports only once its own fix and Prettier have run on the file, which only CI's lint caught before. (95ea11c)

## 0.4.0

### Minor Changes

- ✨ **git-hooks:** `jj-kit-pre-commit --okf <file>` names the okf command to run, a JavaScript or TypeScript file from the repo root, for a repo that can't install okf-tools, such as okf-tools itself. A repo that keeps OKF records with neither okf-tools nor `--okf` now stops a commit of any Markdown file, where it skipped the records without a message; `--no-okf` skips them on purpose. The unlisted flags `--eslint` and a bare `--okf`, which did nothing, are now errors. (58b41a5)

## 0.3.0

### Minor Changes

- ✨ **repo:** `jj-kit-pre-commit` finds a repo's OKF bundles in `okf.config.json` too, the file okf-tools 0.9 reads in place of `package.json`'s `okf` key, comments and trailing commas included, so a repo that keeps its settings there still has its staged records fixed. An `okf.config.json` that's broken or names no bundle stops a commit of any Markdown file with okf's own error. The package now depends on `jsonc-parser`. (fb4c934)

## 0.2.0

### Minor Changes

- ✨ **git-hooks:** `jj-kit-pre-commit` runs `okf check --fix` on staged OKF records before ESLint and Prettier, in a repo whose `package.json` has `okf.bundles` and that installs okf-tools 0.7 or later: it fixes what `okf.rules` turns on, an `index.md` the record made out of date is added to the commit, an error left in either stops it, and `--no-okf` skips the step. (fd397b8)

## 0.1.2

### Patch Changes

- ✨ **readme-badges:** The README's badge row is now written by `jj-kit-readme-badges`, between two marker comments, from a `jj-kit.badges` key in `package.json`; on `jj-kit-git-hooks` the pnpm badge shows only `MAJOR.MINOR.PATCH`, as the root README's does. (6fc1323)

## 0.1.1

### Patch Changes

- 📝 **repo:** The README opens with a row of shields.io badges, sorted by label: CI, coverage, downloads, GitHub, last updated, license, node, npm, OKF, each required peer, provenance and unpacked size, plus types where the package ships them and pnpm on `jj-kit-git-hooks`. (14a6310)

## 0.1.0

### Minor Changes

- ✨ **git-hooks:** Publish the `jj-kit-pre-commit` and `jj-kit-pre-push` commands: pre-commit runs ESLint `--fix` and Prettier `--write` on what's staged and stages the fixes without sweeping in unstaged work, and pre-push runs `pnpm typecheck`, and `pnpm test` with `--test`. (7dfbc7d)

### Patch Changes

- 🔧 **git-hooks:** Find ESLint and Prettier only in the repo's own `node_modules`, so a copy in a parent folder, `NODE_PATH` or Node's global folders no longer runs in place of the "isn't installed" hint; a worktree or submodule without its own install now needs one. (a1a87d4)
