---
"@jjloneman/jj-kit-git-hooks": patch
---

The README's `prepare` line now has each git worktree run its own hooks, those the Claude desktop app makes included, which ran the main checkout's. Replace the old line in your `package.json`, then run `pnpm run prepare` once in each worktree that's already installed.
