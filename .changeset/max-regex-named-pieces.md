---
"@jjloneman/jj-kit-eslint-plugin": minor
"@jjloneman/jj-kit-eslint-config": patch
---

`max-regex-length` now reads a named regex piece, the value of a camelCase `*Pattern` key such as `pathPattern`, or a `const` in the same file whose name reaches a `RegExp` call or such a key, and reports one past the limit, without a fix, under a new `longPiece` message; the config builds `package.json`'s `exports` path pattern from named pieces.
