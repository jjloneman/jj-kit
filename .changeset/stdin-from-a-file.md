---
"@jjloneman/jj-kit-git-hooks": patch
---

Each command the hooks run now reads its input from a temp file, or `/dev/null` when it has none, rather than a pipe, so a commit or push can't hang on a command waiting for the end of its input, as `jj-kit-commit-msg` once did. When the temp folder can't be written, the input still goes through a pipe.
