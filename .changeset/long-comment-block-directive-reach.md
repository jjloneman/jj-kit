---
"@jjloneman/jj-kit-eslint-plugin": patch
---

`long-comment-block` counts a `@ts-expect-error` or `@ts-ignore` as reaching a run exactly when TypeScript's walk back from an error does, past blank lines and lines that open with `//`, so it fixes a run past a block comment and no longer folds one past a code line that opens with `//`, which turned the suppression off.
