---
"@jjloneman/jj-kit-eslint-plugin": patch
---

End a `long-comment-block` run at Deno's `@ts-types=`, `@ts-self-types=` and `@deno-types=` pragmas, in any case, so `--fix` no longer folds one into a starred block, where Deno doesn't read it, and stop reporting a multi-line block that opens with one as bare.
