---
"@jjloneman/jj-kit-git-hooks": minor
---

Publish the `jj-kit-pre-commit` and `jj-kit-pre-push` commands: pre-commit runs ESLint `--fix` and Prettier `--write` on what's staged and stages the fixes without sweeping in unstaged work, and pre-push runs `pnpm typecheck`, and `pnpm test` with `--test`.
