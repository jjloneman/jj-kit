# jj-kit/header-comment-spacing

- One of [`jj-kit-eslint-plugin`](../../README.md#-rules)'s rules, on in
  `recommended`.

- **Reports a file's header block comment that sits right above its first
  import**, with no blank line between, and fixes it by adding the blank line.
  - `perfectionist/sort-imports` moves the comments right above an import with
    it, so when another import sorts above the first one, the header moves down
    into the import list.
  - The first import is the program's first statement after any directive
    prologue, such as `"use client";`, when `sort-imports` sorts it: an
    `import`, an `import x = require()`, or a `const x = require("x")`.
  - The comments it reads are the run `sort-imports` moves with that import:
    each ends on the line right above the next, up to a blank line or an
    `eslint-disable` or `eslint-enable` comment, where `sort-imports` stops: the
    keyword alone or with a space before its rules, not a tab or a line break,
    as perfectionist reads it.
  - It reports the lowest block comment in that run that isn't a directive for
    the line under it, so the blank line goes above any comment that belongs to
    the import: a `//` line, or a block opening with `eslint-disable-next-line`,
    `oxlint-disable-next-line`, `@ts-expect-error`, `@ts-ignore`,
    `prettier-ignore`, a coverage `ignore next`, `biome-ignore`,
    `deno-lint-ignore` or `tslint:disable-next-line`.
  - A file-wide directive block, such as `/* @ts-nocheck */` or
    `/* istanbul ignore file */`, counts as a header, since a move below an
    import can stop it working.
  - It reports whether or not a move is pending, such as above a sole import,
    since the blank line is harmless where `sort-imports` would move nothing.
  - The fix keeps the file's own line break, and, when `sort-imports` reports in
    the same `--fix` pass, it applies first, so the header stays on top.
- **A `//` header isn't reported**, since a `//` line right above a file's first
  import most often belongs to that import.
- **The lowest doc comment, `/** … */`, above a first `require` declaration
  isn't reported**, since it documents the constant, such as with its `@type`,
  and moves with it; the header is then the block above it, if any.
  - One with a file-level tag, `@file`, `@fileoverview`, `@overview`, `@module`,
    `@license` or `@copyright`, opening one of its lines, is still the header,
    and so is any doc comment above an `import`.
- **Options:** none.

- ❌ Fails:

```ts
/*
 * Loads the kit's config.
 */
import { load } from "./load.ts";
```

- ✅ Passes:

```ts
/*
 * Loads the kit's config.
 */

import { load } from "./load.ts";
```
