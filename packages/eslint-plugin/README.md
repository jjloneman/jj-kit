# @jjloneman/jj-kit-eslint-plugin

- The kit's own [ESLint](https://eslint.org) rules, for flat config, under the
  `jj-kit/` namespace.
- Part of [jj-kit](https://github.com/jjloneman/jj-kit), my shared repo kit.

## 📖 Table of contents

- [📦 Install](#-install)
- [🔌 Setup](#-setup)
- [📏 Rules](#-rules)
  - [long-comment-block](#long-comment-block)
  - [no-dotted-jsdoc-param](#no-dotted-jsdoc-param)
  - [pinned-uses](#pinned-uses)

## 📦 Install

- Node 26 or later, and ESLint 10.2 or later, the first release that enforces a
  rule's `meta.languages`.

```sh
pnpm add --save-dev --save-exact @jjloneman/jj-kit-eslint-plugin
```

## 🔌 Setup

- **Extend `recommended` beside your own `files`**, which registers the plugin
  as `jj-kit` and turns every JavaScript rule on as an error.
  - It sets no `files` of its own, so it lints whatever you name, `.vue` or
    `.svelte` files included.
  - `long-comment-block` and `no-dotted-jsdoc-param` read JavaScript only:
    turned on for a file a language plugin parses, such as Markdown, either
    stops ESLint with a config error naming the rule.
  - `pinned-uses` reads YAML, so `recommended` leaves it out; turn it on for
    GitHub's YAML, as [`jj-kit-eslint-config`](../eslint-config/README.md) does.

```ts
import kitPlugin from "@jjloneman/jj-kit-eslint-plugin";
import { defineConfig } from "eslint/config";

export default defineConfig({
  extends: [kitPlugin.configs.recommended],
  files: ["**/*.ts"],
});
```

- **Under another namespace**, register the plugin under your own key and extend
  `recommended` by string; `defineConfig` renames its rules to match.
  - `recommended` still registers the plugin as `jj-kit` too, so a repo that
    already has a different plugin under `jj-kit` gets
    `Cannot redefine plugin "jj-kit"`; register the rules by hand from
    `kitPlugin.rules` there instead.

```ts
export default defineConfig({
  extends: ["docs/recommended"],
  files: ["**/*.ts"],
  plugins: { docs: kitPlugin },
});
```

- **One rule on its own** is a named export too:

```ts
import { NO_DOTTED_JSDOC_PARAM } from "@jjloneman/jj-kit-eslint-plugin";
```

- **`pinned-uses`** goes on beside eslint-plugin-yml, whose flat configs parse
  `.yml` and `.yaml` files:

```ts
export default defineConfig({
  files: [
    ".github/**/*.{yml,yaml}",
    "action.{yml,yaml}",
    "actions/*/action.{yml,yaml}",
  ],
  plugins: { "jj-kit": kitPlugin },
  rules: { "jj-kit/pinned-uses": "error" },
});
```

## 📏 Rules

| Rule                                              | Reports                                          | In `recommended` | Fixable |
| ------------------------------------------------- | ------------------------------------------------ | ---------------- | ------- |
| [`long-comment-block`](#long-comment-block)       | A comment of three lines or more as stacked `//` | Yes              | Yes     |
| [`no-dotted-jsdoc-param`](#no-dotted-jsdoc-param) | A dotted TSDoc `@param` name                     | Yes              | No      |
| [`pinned-uses`](#pinned-uses)                     | A GitHub Actions `uses:` an upstream can move    | No               | No      |

### long-comment-block

- **Reports a comment of three lines or more written as stacked `//` lines**,
  and fixes it to a starred `/* … */` block, with a `*` on each line at the
  comment's indent.
  - A run is `//` comments alone on lines in a row, at one column; a blank `//`
    line counts toward it.
  - A directive (`eslint-…`, `@ts-…`, `prettier-ignore`, a coverage `ignore`,
    `#region`, a `//# sourceMappingURL=`, or Biome's, oxlint's, Deno's or
    TSLint's suppression), a `///` line, a block comment or a gap ends a run,
    and a comment after code on its line is never part of one.
  - The fix keeps each line's column, since `*` takes the place of `// `, and
    the file's own line break.
- **Reports without a fix**:
  - a run holding `*/`, which would end the block early;
  - a run that a `@ts-expect-error` or `@ts-ignore` above it, in any comment,
    still reaches, past blank lines and comments, since TypeScript doesn't look
    past a block's lines to find it.
- **Reports a multi-line block comment that isn't starred**, with no fix: one
  whose `/*` or `*/` shares a line with text, or whose lines between don't open
  with `*`.
  - It leaves alone a `/**` doc block, a `/*!` license block, a directive block
    such as `/* eslint-disable … */`, and a block after code on its line.
- **Options:**
  - `minLines`, the fewest stacked lines reported, `3` by default and at least
    `2`;
  - `partitionPattern`, a regular expression, compiled with the `u` flag (an
    invalid one stops ESLint with an error naming the option), whose matching
    line starts a new comment, so stacked test phases stay apart:

```ts
export default defineConfig({
  extends: [kitPlugin.configs.recommended],
  files: ["**/*.ts"],
  rules: {
    "jj-kit/long-comment-block": [
      "error",
      { partitionPattern: String.raw`^\s*(?:Given|When|Then) - ` },
    ],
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

### no-dotted-jsdoc-param

- **Reports a TSDoc `@param` whose name is dotted**, such as
  `@param options.prefix`.
  - An editor shows a property's doc comment at the call site, but nothing for a
    dotted `@param`, so the doc never reaches the one place it was for.
- **Put the comment on the property in the type literal instead.**
- It reads only `/** */` doc blocks, so it needs no type information and covers
  `.js` and `.mjs` files too.
  - It matches JSDoc's `@arg` and `@argument` aliases, its `employees[].name`
    form for an array's elements, a `{type}` with up to two levels of nested
    braces on one line, such as `{{ retry: { limit: number } }}`, an optional
    `[name]` or `[ name ]`, a Unicode name, and a line with no leading `*`.
  - Like TSDoc, it reads a `@param` partway through a line as a tag too, such as
    one after a single-line block's summary, unless it's glued to a word or sits
    in an inline code span.
  - It skips lines inside a fenced code block, such as an `@example`'s, read as
    TSDoc reads one: ` ``` ` right after the line's `* `, closed by the next
    such line.
    - A fence that never closes hides nothing, and a `@param` indented four
      spaces is still checked, since TSDoc has no indented code blocks.
- **Not fixable**: moving the text means finding the matching property, deleting
  it rather than moving it when the type is imported, and re-wrapping the prose.

- ❌ Fails:

```ts
/**
 * Formats a label.
 *
 * @param options.prefix - the text before the label.
 * @returns the prefix.
 */
function label(options: { prefix: string }): string {
  return options.prefix;
}
```

- ✅ Passes:

```ts
/**
 * Formats a label.
 *
 * @returns the prefix.
 */
function label({
  prefix,
}: {
  /** The text before the label. */
  prefix: string;
}): string {
  return prefix;
}
```

### pinned-uses

- **Reports a `uses:` that an upstream could move**, in a workflow or an
  action's `action.yml`.
- **It passes three forms:**
  - a local path inside the repo, such as `./actions/setup` or
    `./.github/workflows/ci.yml`, with no `.` or `..` segment that could climb
    out of it;
  - a container image pinned by digest, `docker://<image>@sha256:<64 hex>`;
  - a full 40-character commit SHA with its exact tag on the same line, as
    `# vX.Y.Z`, which Renovate reads to update the pin, and no `.` or `..` as
    its owner, repo or a path segment.
- **It reports an empty `uses:`**, a bare anchor or tag included, as it does
  `uses: ~`; a mapping or a sequence is some other key, such as an input named
  `uses`, so it's left alone.
- **It reads through a YAML anchor or tag**, such as `uses: &checkout …`, and
  reports an alias, `uses: *checkout`, since it can't follow one to its anchor;
  write the pinned value where it's used.
- **Not fixable**: the SHA has to be looked up from the tag, with
  `gh api repos/<owner>/<repo>/commits/<tag> -q .sha`.
- It reads YAML through eslint-plugin-yml's `yml/yaml` language, so ESLint stops
  with a config error if it's turned on for another language.

- ❌ Fails:

```yaml
steps:
  - uses: actions/checkout@v7
```

- ✅ Passes:

```yaml
steps:
  - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
```
