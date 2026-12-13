---
"@jjloneman/jj-kit-eslint-config": minor
---

Lint `.json5` files, which ESLint skipped before, with eslint-plugin-jsonc's JSON5 preset and keys alphabetized at every level, and pnpm's `package.json5` in `package.json`'s order; a `.json5` file with unsorted keys, an empty one, or one a repo's own config object reaches with the kit's JavaScript rules, such as `sortImportsRules()` for `scripts/*`, now fails lint; `eslint --fix` sorts the keys.
