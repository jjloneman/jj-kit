---
"@jjloneman/jj-kit-eslint-config": minor
"@jjloneman/jj-kit-eslint-plugin": minor
---

Add `jj-kit/table-test-description`, which reports a `test.each` or `describe.each` title with no `$description`, a table of plain values named by `%s` included, and a row written in place with no `description`. The config's `vitest` option turns it on, along with `vitest/require-top-level-describe`, which reports a test or a hook outside any `describe`. Neither has a fix: name each row, and move each hook into the `describe` blocks that need it, or turn either rule off. `jj-kit/test-phase-comments` now also reads a test made by `test.scoped`.
