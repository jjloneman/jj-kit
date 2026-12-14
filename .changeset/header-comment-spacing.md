---
"@jjloneman/jj-kit-eslint-config": minor
"@jjloneman/jj-kit-eslint-plugin": minor
---

Add `jj-kit/header-comment-spacing`, on in `recommended` and in the shared TypeScript config: it wants a blank line between a file's header block comment and its first import, which `perfectionist/sort-imports` would otherwise move the header with, and adds it with `--fix`.
