# jj-kit/no-dotted-jsdoc-param

- One of [`jj-kit-eslint-plugin`](../../README.md#-rules)'s rules.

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
