---
"@jjloneman/jj-kit-zsh-lint": patch
---

A `}` that closes something else on a function's opening line, such as `${1}`, no longer ends the function there, so `no_argzero_in_function` and `function_limit` check its whole body. Stopping a run with a signal no longer prints a zsh warning.
