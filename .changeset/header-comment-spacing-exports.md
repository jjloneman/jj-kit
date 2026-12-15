---
"@jjloneman/jj-kit-eslint-config": minor
"@jjloneman/jj-kit-eslint-plugin": minor
---

Extend `jj-kit/header-comment-spacing` past imports: it now also wants a blank line under a file's header comment above a first `export … from`, which `perfectionist/sort-exports` moves, or a first named function, class, type, interface or enum, which `perfectionist/sort-modules` moves, and it reports TypeScript's `//` file pragmas, such as `// @ts-check` and `/// <reference … />`, which stop working once moved below code. A doc comment above a first declaration or re-export stays attached to it, unless it holds a file-level tag such as `@packageDocumentation` or a JSX pragma. `jj-kit-eslint-config` also turns the rule on in its `sortModulesMainLast` JavaScript scripts.
