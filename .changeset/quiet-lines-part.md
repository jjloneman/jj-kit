---
"@jjloneman/jj-kit-eslint-config": minor
---

Ask for a blank line above and below each `do`, `for`, `if`, `switch`, `try` and `while` statement and each `const`, `let`, `using` or `export default` value that wraps, exported or not, and above each `return`, through `@stylistic/padding-line-between-statements`, which padded only a call that wraps before. One-line declarations stay grouped. `eslint --fix`, then Prettier, adds the missing lines; run both twice, since a statement Prettier wraps is padded only by the next `eslint --fix`.
