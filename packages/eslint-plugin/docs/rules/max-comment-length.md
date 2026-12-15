# jj-kit/max-comment-length

- One of [`jj-kit-eslint-plugin`](../../README.md#-rules)'s rules.
- Its config example imports `kitPlugin` and `defineConfig` as the README's
  [Setup](../../README.md#-setup) does.

- **Reports a comment that runs past column 80**, line by line, since Prettier
  wraps code but never a comment.
  - Each line a comment covers is measured from the line's start to where the
    comment ends on it, so a trailing comment after code counts too: move it
    above its line.
    - Code past 80 with no comment past 80 isn't reported, and neither is code
      after a block comment's end, such as a JSX comment's closing `}`.
  - Each line of a multi-line block is reported on its own.
  - Columns count code points, with a tab as one, as
    [`max-regex-length`](max-regex-length.md) counts them, so an astral
    character counts once.
    - Prettier and `@stylistic/max-len` count a tab as more, and Prettier counts
      a wide character, such as an emoji, as two, so a line holding one can
      measure differently.
  - Lines are numbered as the file's language numbers them: in JavaScript, CR,
    CRLF, U+2028 and U+2029 each end one.
    - In JSONC, a comment's position counts a lone CR, U+2028 or U+2029 as a
      line break where the file's lines don't, so a comment after one can be
      missed; Prettier's `endOfLine: "lf"` rewrites a lone CR.
  - In YAML and JSON, a short trailing comment after a long value is reported
    too: move it above its line.
- **Leaves alone a line no wrap can bring within the limit**: one whose word
  running past the limit would still end past it placed where the line's text
  starts.
  - A word is a run of characters with no space; a code span, with anything
    touching it, counts as one, since TSDoc rejects a code span split across
    lines. A backtick with no partner later on the line is plain text; one with
    a partner opens a code span, as TSDoc reads it.
  - The text starts after the comment's `//` or `#`s, a block line's `*`, or a
    block's opening, counted as wide as the `*` it would wrap onto, and the
    spaces after them; a trailing comment's starts where it would start moved
    above its line.
  - So a URL too long for a line of its own passes, but a URL that fits on a
    line of its own is reported, since the line can break before it, and so is a
    line whose text before such a URL already runs past the limit.
- **Leaves directives alone**, whole:
  - a comment ESLint reads as inline config, in any language: in JavaScript, a
    block's `eslint-disable`, `eslint-enable`, `eslint`, `global`, `globals` or
    `exported`, and a line's `eslint-disable-line` or
    `eslint-disable-next-line`; in YAML and JSONC, the `eslint-*` ones alone;
    - a block opening with `global` or `exported` is one, since ESLint declares
      globals from it;
  - a `//` comment [`long-comment-block`](long-comment-block.md) reads as a
    tool's directive, in JavaScript and JSONC, such as `prettier-ignore`, a line
    `eslint-disable`, Biome's, oxlint's, Deno's or TSLint's suppression, a
    coverage `ignore`, `#region`, a pragma, `//# sourceMappingURL=` or a `///`
    line;
  - a YAML comment opening with `yaml-language-server:`, a Renovate regex
    manager's `renovate:`, `zizmor:`, `prettier-ignore`, or `yamllint` with
    `disable` or `enable`, own-line or trailing, since each tool reads only that
    one comment;
  - a shebang.
  - TypeScript's `@ts-expect-error` and `@ts-ignore` are checked like any
    comment, since TypeScript still applies one whose reason wraps onto the next
    `//` line; wrap one by hand, since the fix leaves it alone.
- **Leaves a pin's tag alone**: a YAML trailing comment after a value that ends
  in a full 40-character commit SHA or a `sha256` digest, after an `@`, a space
  or a quote, such as `uses: <action>@<sha> # vX.Y.Z` or pre-commit's
  `rev: <sha>  # frozen: vX.Y.Z`, since [`pinned-uses`](pinned-uses.md),
  Renovate and pre-commit read the tag on that line.
- **To let a line through**, such as a Markdown table's row in a doc comment,
  wrap the comment in `/* eslint-disable jj-kit/max-comment-length */` and
  `/* eslint-enable jj-kit/max-comment-length */`, since an
  `eslint-disable-next-line` above a block reaches only its first line.
- **`--fix` wraps the simple forms**, in JavaScript and TypeScript, each alone
  on its line:
  - a one-line `/** … */` comment of plain prose, into a starred block;
  - the same comment with one `@example` after its prose, into a starred block
    with a blank line above the tag, when the tag fits whole on its own line;
  - a `//` comment with no `//` comment on the line above or below, onto a
    second `//` line, when two lines are enough, since
    [`long-comment-block`](long-comment-block.md) reports three.
- **Every other comment is reported without a fix**, to wrap by hand:
  - a line inside a multi-line block, whose bullets, indents and tags take
    judgment;
  - a comment with code on its line, which has to move above it;
  - a `//` comment beside another `//` comment, such as a test's long
    `// Then - …` line under its `// When - …`, or one that ends like
    commented-out code, in `;`, `,`, `{`, `}`, `(` or `[`;
  - a plain `/* … */` or a license's `/*! … */` comment;
  - a doc comment holding any other tag, or an inline one such as `{@link}`,
    which TypeScript stops reading once it's split across lines;
  - a comment a line of which would open with an `@`, a tool's directive or what
    Markdown reads as a bullet, heading, quote, table row, numbered item, HTML
    tag or `~~~` fence, or would end in a backslash;
  - a doc comment that closes with `**/`;
  - a cspell directive, such as `cspell:ignore`, or a type test's `$ExpectType`,
    which each tool reads only to its line's end;
  - a comment right under a next-line directive, such as
    `eslint-disable-next-line`, which covers one line only;
  - a comment with an unpaired or doubled backtick, a tab or a no-break space in
    its text, or anything but one space before it;
  - a comment set in so far that its wrapped lines would have no room;
  - a YAML or JSONC comment.
- **Known limits of the fix:**
  - A one-line directive of a tool the rule doesn't know is wrapped like prose.
  - A directive that counts lines, such as `/* c8 ignore next 3 */`, may cover
    less code once a comment it counts takes more lines.
  - With `long-comment-block`'s `minLines: 2`, the two `//` lines then become a
    block, and both rules settle.
- **Reads JavaScript's comments, and YAML's and JSONC's** through
  eslint-plugin-yml's `yml/yaml` and eslint-plugin-jsonc's `jsonc/x` languages;
  ESLint refuses it on any other language, and a Vue template's `<!-- -->`
  comments aren't checked.
  - In YAML, wrap a run of lines in `# eslint-disable` and `# eslint-enable`
    comments to let it through.
- **Options:**
  - `max`, the last column a comment may end at, `80` by default:

```ts
export default defineConfig({
  extends: [kitPlugin.configs.recommended],
  files: ["**/*.ts"],
  rules: {
    "jj-kit/max-comment-length": ["error", { max: 100 }],
  },
});
```

- ❌ Fails, a doc comment whose last word ends at column 82:

```ts
/** The parts of `sort-imports` the rule reads, with the `meta` it always sets. */
type SortImports = { meta: object };
```

- ✅ Passes, as `--fix` wraps it:

```ts
/**
 * The parts of `sort-imports` the rule reads, with the `meta` it always sets.
 */
type SortImports = { meta: object };
```

- ✅ Passes, a URL no wrap can bring within 80 columns:

```ts
/**
 * - Its reasons are recorded in jj-kit:
 *   https://github.com/jjloneman/jj-kit/blob/main/docs/decisions/github-yaml-order.md
 */
```
