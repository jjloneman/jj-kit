# jj-kit/header-comment-spacing

- One of [`jj-kit-eslint-plugin`](../../README.md#-rules)'s rules, on in
  `recommended`.

- **Reports a file's header comment that sits right above its first import,
  re-export or declaration**, with no blank line between, and fixes it by adding
  the blank line.
  - perfectionist's sorters move the comments right above a statement with it,
    so when another statement sorts above the first one, the header moves down
    with it.
  - The first statement is the program's first after any directive prologue,
    such as `"use client";`, when one of these sorters sorts it, as
    perfectionist 5.14.0 reads them:
    - `sort-imports`: an `import`, an `import x = require()`, or a
      `const x = require("x")`;
    - `sort-exports`: an `export * from`, `export * as x from` or
      `export { … } from`, but not an export of local names;
    - `sort-modules`: a named interface, type alias, enum, class or function,
      `declare function` included, bare or under `export` or `export default`;
      an anonymous default export, a namespace, a variable or an arrow function
      isn't one.
  - The comments it reads are the run the sorter moves with that statement, from
    its first decorator when that comes before its `export`: each ends on the
    line right above the next, up to a blank line or an `eslint-disable` or
    `eslint-enable` comment, where perfectionist stops: the keyword alone or
    with a space before its rules, not a tab or a line break, as perfectionist
    reads it.
  - It reports the lowest comment in that run that can be a header, so the blank
    line goes above any comment that belongs to the statement:
    - a block that isn't a directive for the line under it, one opening with
      `eslint-disable-next-line`, `oxlint-disable-next-line`,
      `@ts-expect-error`, `@ts-ignore`, `prettier-ignore`, a coverage
      `ignore next`, `biome-ignore`, `deno-lint-ignore` or
      `tslint:disable-next-line`;
    - or a `//` line that's one of TypeScript's file pragmas, `// @ts-check`,
      `// @ts-nocheck`, `/// <reference … />`, `/// <amd-module … />` or
      `/// <amd-dependency … />`, read as TypeScript reads them, which stop
      working once moved below code.
    - It also reports two such lines TypeScript reads as no pragma, an AMD
      pragma missing its argument and a pragma under a directive prologue, where
      the blank line is harmless.
  - A file-wide directive block, such as `/* istanbul ignore file */` or a JSX
    pragma, counts as a header, since the sorter drags it below code too.
  - It reports whether or not a move is pending, such as above a sole import or
    function, since the blank line is harmless where the sorter would move
    nothing.
    - So it reports where a sorter isn't on at all, such as above a first
      `import` in a JavaScript script `jj-kit-eslint-config`'s
      `sortModulesMainLast` names, where only `sort-modules` runs.
  - The fix keeps the file's own line break, and, when the sorter reports in the
    same `--fix` pass, it applies first, so the header stays on top.
- **Any other `//` header isn't reported**, since a `//` line right above a
  file's first statement most often belongs to that statement.
- **The lowest doc comment, `/** … */`, above a first statement other than an
  `import` isn't reported**, since it documents that statement, as a `require`'s
  `@type`, a function's JSDoc or a re-export's `@internal` does, and moves with
  it; the header is then the comment above it, if any.
  - One opening a line with a file-level tag, `@file`, `@fileoverview` or
    `@fileOverview`, `@overview`, `@module`, `@license`, `@copyright`,
    `@packageDocumentation`, `@jest-environment`, `@vitest-environment`,
    `@format` or `@prettier`, or holding a JSX pragma, is still the header, and
    so is any doc comment above an `import`.
  - So a barrel's header written as a plain doc comment, above its first
    `export * from`, isn't reported: tag it `@packageDocumentation`, or put a
    blank line under it.
- **Options:** none.

- ❌ Fails:

```ts
/*
 * Loads the kit's config.
 */
import { load } from "./load.ts";
```

```ts
// @ts-check
export function run() {}
```

- ✅ Passes:

```ts
/*
 * Loads the kit's config.
 */

import { load } from "./load.ts";
```

```ts
/** Runs the script. */
export function run() {}
```
