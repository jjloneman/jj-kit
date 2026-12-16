# @jjloneman/jj-kit-git-hooks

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
