---
"@jjloneman/jj-kit-doctor": minor
---

Report `@jjloneman/jj-kit-zsh-lint`, for repos that hold zsh, and add a gate, `check/zsh-lint`, which fails `--check` in a repo that uses the package when its `check` script isn't seen to run `jj-kit-zsh-lint`.
