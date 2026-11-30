---
"@jjloneman/jj-kit-git-hooks": patch
---

Find ESLint and Prettier only in the repo's own `node_modules`, so a copy in a parent folder, `NODE_PATH` or Node's global folders no longer runs in place of the "isn't installed" hint; a worktree or submodule without its own install now needs one.
