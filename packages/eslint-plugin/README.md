# @jjloneman/jj-kit-eslint-plugin

- The kit's own [ESLint](https://eslint.org) rules, for flat config, under the
  `jj-kit/` namespace.
- Part of [jj-kit](https://github.com/jjloneman/jj-kit), my shared repo kit.

## 📖 Table of contents

- [📦 Install](#-install)
- [🔌 Setup](#-setup)
- [📏 Rules](#-rules)
  - [emoji-job-step-names](#emoji-job-step-names)
  - [long-comment-block](#long-comment-block)
  - [multi-key-item-spacing](#multi-key-item-spacing)
  - [no-blank-line-in-import-group](#no-blank-line-in-import-group)
  - [no-dotted-jsdoc-param](#no-dotted-jsdoc-param)
  - [pinned-uses](#pinned-uses)

## 📦 Install

- Node 26 or later, and ESLint 10.2 or later, the first release that enforces a
  rule's `meta.languages`.
- [eslint-plugin-perfectionist](https://perfectionist.dev) 5.14 or a later 5.x,
  an optional peer, only for `no-blank-line-in-import-group`.
- [eslint-plugin-yml](https://ota-meshi.github.io/eslint-plugin-yml/) 3.x, an
  optional peer, only for the YAML rules, which run on its `yml/yaml` language.

```sh
pnpm add --save-dev --save-exact @jjloneman/jj-kit-eslint-plugin
```

## 🔌 Setup

- **Extend `recommended` beside your own `files`**, which registers the plugin
  as `jj-kit` and turns every rule marked "Yes" under [Rules](#-rules) on as an
  error.
  - It sets no `files` of its own, so it lints whatever you name, `.vue` or
    `.svelte` files included.
  - `long-comment-block` and `no-dotted-jsdoc-param` read JavaScript only:
    turned on for a file a language plugin parses, such as Markdown, either
    stops ESLint with a config error naming the rule.
  - The YAML rules, `emoji-job-step-names`, `multi-key-item-spacing` and
    `pinned-uses`, read YAML, so `recommended` leaves them out; turn them on for
    your YAML, as [`jj-kit-eslint-config`](../eslint-config/README.md) does.
  - `no-blank-line-in-import-group` needs eslint-plugin-perfectionist and the
    options you give `perfectionist/sort-imports`, so `recommended` leaves it
    out too; turn it on beside `sort-imports`, as `jj-kit-eslint-config` does.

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

- **The YAML rules** go on beside eslint-plugin-yml, whose flat configs parse
  `.yml` and `.yaml` files: `multi-key-item-spacing` for every YAML file, the
  other two for GitHub's:

```ts
export default defineConfig(
  {
    files: ["**/*.{yml,yaml}"],
    plugins: { "jj-kit": kitPlugin },
    rules: { "jj-kit/multi-key-item-spacing": "error" },
  },
  {
    files: [
      ".github/**/*.{yml,yaml}",
      "action.{yml,yaml}",
      "actions/*/action.{yml,yaml}",
    ],
    plugins: { "jj-kit": kitPlugin },
    rules: {
      "jj-kit/emoji-job-step-names": "error",
      "jj-kit/pinned-uses": "error",
    },
  }
);
```

## 📏 Rules

| Rule                                                              | Reports                                                       | In `recommended` | Fixable |
| ----------------------------------------------------------------- | ------------------------------------------------------------- | ---------------- | ------- |
| [`emoji-job-step-names`](#emoji-job-step-names)                   | A GitHub Actions job's or step's `name` with no leading emoji | No               | No      |
| [`long-comment-block`](#long-comment-block)                       | A comment of three lines or more as stacked `//`              | Yes              | Yes     |
| [`multi-key-item-spacing`](#multi-key-item-spacing)               | A multi-key YAML list item with no blank line beside it       | No               | Yes     |
| [`no-blank-line-in-import-group`](#no-blank-line-in-import-group) | A blank line inside an import group with no comment under it  | No               | Yes     |
| [`no-dotted-jsdoc-param`](#no-dotted-jsdoc-param)                 | A dotted TSDoc `@param` name                                  | Yes              | No      |
| [`pinned-uses`](#pinned-uses)                                     | A GitHub Actions `uses:` an upstream can move                 | No               | No      |

### emoji-job-step-names

- **Reports a job's or a named step's `name` that doesn't open with an emoji**,
  in a workflow's `jobs.<id>` and `jobs.<id>.steps`, and in a composite action's
  `runs.steps`.
  - An emoji in each name makes the jobs and steps easy to scan in the Actions
    UI and a PR's checks.
- **It reads Unicode's `RGI_Emoji` set**, whole sequences such as keycaps
  (`1️⃣`), flags (`🇳🇱`), ZWJ sequences (`👩‍💻`) and skin tones (`👍🏽`).
  - A symbol with a text default, such as `☁` or `⬆`, counts only with U+FE0F
    after it, as `☁️`, since without it many platforms draw it as plain text.
  - A bare digit, `#`, `©` or `™` doesn't count.
  - No space is needed after the emoji.
- **It leaves every other `name` alone**: an action's input under `with:`, a
  matrix entry's, an environment's, a service's, and a workflow's, an action's
  or an issue form's own.
  - An unnamed step, or one whose `name` is empty, blank or null, passes; a
    number, a boolean or a `${{ }}` expression is reported.
- **It reads through a YAML anchor or tag** on the name, its key, the job, the
  step or `steps`, and reports an alias, `name: *step`, since it can't follow
  one to its anchor.
  - A `name` a merge key, `<<: *defaults`, brings in is invisible to it.
- **Not fixable**: it can't pick the emoji.

- ❌ Fails:

```yaml
jobs:
  test:
    name: Tests
    runs-on: ubuntu-latest
    steps:
      - name: Run the tests
        run: pnpm test
```

- ✅ Passes:

```yaml
jobs:
  test:
    name: 🧪 Tests
    runs-on: ubuntu-latest
    steps:
      - name: 🧪 Run the tests
        run: pnpm test
```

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

### multi-key-item-spacing

- **Reports two neighboring items of a YAML list with no blank line between them
  when either is a mapping with more than one key**, such as a workflow step
  with `with:`.
  - Single-key items, such as `- uses: …`, may sit together, or apart.
  - A multi-key item is hard to tell from its neighbor's keys without the blank
    line.
- **What counts as a multi-key item:**
  - a block or flow mapping with two or more keys, a merge key `<<` included,
    read through any anchor or tag on it;
  - not an alias, `- *step`, since the rule can't see what it points to.
- **Where the blank line may go:** anywhere between the earlier item and the
  later item's `-`, above or below a comment between them; a line of spaces
  counts.
- **What it skips:**
  - a flow list, `[a, b]`, which Prettier lays out;
  - the gaps on both sides of an empty item, `-` alone, which has no position of
    its own.
- **Fixable**: `--fix` adds a line break after the earlier item, below any
  comment indented inside it, copying a `\r\n` ending.
  - **Except right after a keep-chomping block scalar, `|+`**, whose value would
    gain the blank line, unless a comment indented inside the item follows the
    scalar and ends it, where `--fix` puts the blank line below that comment;
    otherwise add a comment there, or use `|`.
  - Prettier keeps one blank line between list items but never adds one, so it
    doesn't undo the fix.

- ❌ Fails:

```yaml
steps:
  - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
  - uses: ./actions/setup
    with:
      cache: true
  - run: pnpm test
```

- ✅ Passes:

```yaml
steps:
  - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1

  - uses: ./actions/setup
    with:
      cache: true

  - run: pnpm test
```

### no-blank-line-in-import-group

- **Reports a blank line between two imports of one `perfectionist/sort-imports`
  group**, unless a comment follows it, and deletes it.
  - A blank line there reads like a group boundary that isn't one, and a re-sort
    by `eslint --fix` can leave one behind.
  - A blank line above a comment, an ESLint directive included, passes, as
    `@stylistic/lines-around-comment` asks for one there.
  - It checks only the groups whose `newlinesInside` is `"ignore"`, so a comment
    can sit inside them: the global option, from the options or
    `settings.perfectionist`, or a group's own, in a group object or a custom
    group.
  - Every other group, on a number or perfectionist's default `0`, is left to
    `sort-imports`, which already checks it.
- **It groups imports exactly as `sort-imports` does**, by running it inside, so
  give both rules the same options; it takes `sort-imports`' own options schema.
  - On different options the two disagree on where a group ends, and
    `eslint --fix` loops between them, deleting and re-adding the blank line
    between two of your groups.
  - `partitionByNewLine`, in the options or in `settings.perfectionist`, turns
    it off, since a blank line is then a boundary by design.
  - With `partitionByComment`, a comment starts a new partition, so a blank line
    under it is left alone.
  - A `require()` declaration counts as an import, as `sort-imports` counts it,
    a function body's included.
  - So does a side-effect import, which `sort-imports` groups but never moves; a
    blank line meant to set one apart needs a comment under it saying why.
  - It runs `sort-imports` a second time on each file, which costs some lint
    time.
  - The blank line between groups is left to `sort-imports`.
- **Fixable**: the fix deletes only the blank lines it reports, so
  `sort-imports`' order fix and its own settle in ESLint's next `--fix` pass.

```ts
const SORT_IMPORTS = { newlinesInside: "ignore", type: "alphabetical" };

export default defineConfig({
  extends: [perfectionist.configs["recommended-alphabetical"]],
  files: ["**/*.ts"],
  plugins: { "jj-kit": kitPlugin },
  rules: {
    "jj-kit/no-blank-line-in-import-group": ["error", SORT_IMPORTS],
    "perfectionist/sort-imports": ["error", SORT_IMPORTS],
  },
});
```

- ❌ Fails:

```ts
import { a } from "alpha";

import { b } from "bravo";
```

- ✅ Passes:

```ts
import { a } from "alpha";

// Why bravo.
import { b } from "bravo";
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
