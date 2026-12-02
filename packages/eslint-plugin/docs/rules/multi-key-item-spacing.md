# jj-kit/multi-key-item-spacing

- One of [`jj-kit-eslint-plugin`](../../README.md#-rules)'s rules.
- It reads YAML, so `recommended` leaves it out: turn it on beside
  eslint-plugin-yml, as the README's [Setup](../../README.md#-setup) shows.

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
