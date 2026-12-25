# jj-kit/long-comment-block

- One of [`jj-kit-eslint-plugin`](../../README.md#-rules)'s rules.
- Its config example imports `kitPlugin` and `defineConfig` as the README's
  [Setup](../../README.md#-setup) does.

- **Reports a comment of three lines or more written as stacked `//` lines**,
  and fixes it to a starred `/* … */` block, with a `*` on each line at the
  comment's indent.
  - A run is `//` comments alone on lines in a row, at one column; a blank `//`
    line counts toward it.
  - A directive (`eslint-…`, TypeScript's `@ts-expect-error`, `@ts-ignore`,
    `@ts-nocheck` or `@ts-check`, these two in any case, `prettier-ignore`, a
    coverage `ignore`, `#region`, Biome's, oxlint's, Deno's or TSLint's
    suppression, one of Deno's type pragmas, or a JSX pragma anywhere in the
    line), a `//# sourceMappingURL=` or `//# sourceURL=` line or its legacy
    `//@` form, a `///` line, a block comment or a gap ends a run, and a comment
    after code on its line is never part of one.
  - `@ts-expect-error` and `@ts-ignore` end a run however their name runs on,
    such as `@ts-ignore-next`, since TypeScript reads those too, but
    `//* @ts-ignore` doesn't, since TypeScript doesn't.
  - Deno's type pragmas are `@ts-types=`, `@ts-self-types=` and the legacy
    `@deno-types=`, in any case and with any spacing before the `=`, since Deno
    reads one only at a comment's start, which a starred block's `*` hides.
  - JSX pragmas are `@jsx`, `@jsxFrag`, `@jsxImportSource`, `@jsxRuntime` and
    Deno's `@jsxImportSourceTypes`, in any case, ending at whitespace or the
    line's end, since TypeScript, Deno and swc read one only in a block comment,
    so a fold would turn a `//` one on.
  - The fix keeps each line's column, since `*` takes the place of `// `, and
    the file's own line break.
- **Reports without a fix**:
  - a run holding `*/`, which would end the block early;
  - a run that a `@ts-expect-error` or `@ts-ignore` above it, in any kind of
    comment TypeScript reads it in, still reaches, since a block between would
    stop TypeScript finding it.
    - It reaches past lines that are blank or open with `//` once trimmed, and
      stops at any other, as TypeScript's walk back from an error's line does.
    - TypeScript reads each line as text, so a line of a block or of code stops
      it, but a template literal's, a string's, JSX text's or a block's later
      line that opens with `//` doesn't.
    - TypeScript reads one in a block from the block's start when it's one line,
      and only from its last line when it's more, so a block that opens with one
      and goes on to prose reaches nothing.
    - Code after the directive on the directive's line doesn't stop it reaching
      the run, since TypeScript reads the directive's line whatever follows it.
    - A shebang is no place TypeScript reads one, so `#! @ts-ignore` reaches
      nothing.
- **Reports a multi-line block comment that isn't starred**, with no fix: one
  whose `/*` or `*/` shares a line with text, or whose lines between don't open
  with `*`.
  - It leaves alone a `/**` doc block, a `/*!` license block, a directive block
    and a block after code on its line.
  - A directive block opens with ESLint's, oxlint's, Biome's, Deno's or TSLint's
    directive, a TypeScript `@ts-` directive, one of Deno's type pragmas,
    `prettier-ignore`, a coverage `ignore`, `global`, `exported`, `jshint`,
    `jslint`, a webpack magic comment or `#region`, such as
    `/* eslint-disable … */`, or holds a JSX pragma anywhere, whose value
    starring can change, or a `@ts-expect-error` or `@ts-ignore` on its last
    line, which a starred block would move off the line TypeScript reads.
- **Options:**
  - `minLines`, the fewest stacked lines reported, `3` by default and at least
    `2`;
  - `partitionPattern`, a regular expression, compiled with the `u` flag (an
    invalid one stops ESLint with an error naming the option), whose matching
    line starts a new comment, so stacked test phases stay apart, with the
    plugin's `PHASE_PATTERN`:

```ts
import kitPlugin, { PHASE_PATTERN } from "@jjloneman/jj-kit-eslint-plugin";
import { defineConfig } from "eslint/config";

export default defineConfig({
  extends: [kitPlugin.configs.recommended],
  files: ["**/*.ts"],
  rules: {
    "jj-kit/long-comment-block": ["error", { partitionPattern: PHASE_PATTERN }],
  },
});
```

- ❌ Fails:

```ts
// The step runs this file with Node.
//
// - Setting `process.exitCode` lets the output flush first.
process.exitCode = run();
```

- ✅ Passes:

```ts
/*
 * The step runs this file with Node.
 *
 * - Setting `process.exitCode` lets the output flush first.
 */
process.exitCode = run();
```
