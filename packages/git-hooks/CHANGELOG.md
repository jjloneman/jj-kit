# @jjloneman/jj-kit-git-hooks

## 0.1.0

### Minor Changes

- ✨ **git-hooks:** Publish the `jj-kit-pre-commit` and `jj-kit-pre-push` commands: pre-commit runs ESLint `--fix` and Prettier `--write` on what's staged and stages the fixes without sweeping in unstaged work, and pre-push runs `pnpm typecheck`, and `pnpm test` with `--test`. (7dfbc7d)

### Patch Changes

- 🔧 **git-hooks:** Find ESLint and Prettier only in the repo's own `node_modules`, so a copy in a parent folder, `NODE_PATH` or Node's global folders no longer runs in place of the "isn't installed" hint; a worktree or submodule without its own install now needs one. (a1a87d4)
