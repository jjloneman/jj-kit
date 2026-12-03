---
"@jjloneman/jj-kit-eslint-config": patch
---

Register `@typescript-eslint`, `@stylistic`, `tsdoc`, `perfectionist` and `jj-kit` for every file, so a later config object can turn their rules on for a glob that also reaches a `.mjs` file, rather than ESLint stopping with "Could not find plugin"; a repo that registers its own copy of one of them for any file now gets "Cannot redefine plugin" there
