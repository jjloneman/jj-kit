---
"@jjloneman/jj-kit-eslint-config": minor
---

Add a `sortImportsOverrides` option to `createConfig` that sets `perfectionist/sort-imports` and `jj-kit/no-blank-line-in-import-group` for some TypeScript files, merging each entry's options over the repo's `sortImports` and narrowing its globs to the kit's TypeScript files, and export its `SortImportsOverride` type
