---
"@jjloneman/jj-kit-eslint-config": minor
"@jjloneman/jj-kit-eslint-plugin": minor
---

`jj-kit/lines-around-comment` wraps `@stylistic/lines-around-comment` and lets a comment open a value or a list, such as a doc comment above a union's first member right after `=`, or a comment after `(`, `{`, `<` or an operator, where Prettier deletes the blank line; `jj-kit-eslint-config` turns it on in place of stylistic's, on the same options, so an `eslint-disable` comment or a later override naming `@stylistic/lines-around-comment` now names `jj-kit/lines-around-comment` instead.
