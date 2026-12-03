---
"@jjloneman/jj-kit-eslint-config": minor
"@jjloneman/jj-kit-eslint-plugin": patch
---

Export `sortImportsRules(overrides)` and its `SortImportsRules` type, which set `perfectionist/sort-imports` and `jj-kit/no-blank-line-in-import-group` to one object merged over the kit's defaults, for a later config object that changes import options for some files, and point `no-blank-line-in-import-group`'s docs at it
