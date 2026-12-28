# jj-kit/no-first-only-replace

- One of [`jj-kit-eslint-plugin`](../../README.md#-rules)'s rules.

- **Reports a `.replace` whose pattern is a string that code nearly always means
  to replace everywhere**, such as `text.replace("\n", "\r\n")`.
  - With a string pattern, `replace` changes only the first match, so the rest
    of the text is left as it was.
- **Use `replaceAll` instead**, which the rule suggests in your editor.
- **These patterns are reported:**
  - one character that text is often escaped or cleaned of: `'`, `"`, `\`, `&`,
    `<`, `>`, `*`, `|`, `{`, `}`, `[`, `]`, `%`, `$`, a tab or a line break,
    `\r\n` included;
  - a step up a path: `..`, `../`, `/..` or `/../`;
  - a URL escape, such as `%20`, or any pattern but an empty one replaced with
    one.
  - All but `\r\n` are the ones CodeQL's
    [`js/incomplete-sanitization`](https://codeql.github.com/codeql-query-help/javascript/js-incomplete-sanitization/)
    reports, so lint finds them before a pull request's scan does.
- **Any other string passes**, such as `"name:"`, since a longer one often means
  the first match.
- It reads the pattern from a string, a template with nothing to fill in, a `+`
  of them, or a `const` in the same file set to one.
- **These calls are left alone:**
  - one that removes a single `\n`, `\r\n`, `%` or `$`, such as a trailing line
    break, with no other replacement chained to it;
  - a pair taken off a value, opening mark first, as
    `.replace("[", "").replace("]", "")` for brackets, braces or quotes;
  - one in a loop that assigns straight back to what it reads, as
    `for (const value of values) text = text.replace("*", value)`, where
    `replaceAll` would fill in every `*` with the first value.
    - It's still reported where the loop declares what it reads, as `row` in
      `row.name = row.name.replace("&", "&amp;")`, or its whole index, as `i` in
      `lines[i]` but not `lines[i + 1]`, and where the assignment goes through a
      condition.
- **When only the first match is meant**, turn the rule off on that line and say
  why.
- **Not fixable**, only suggested, since `replaceAll` changes what the code
  does.
  - It needs a string and the ES2021 library; the rule reads no types, so it
    can't check either.
- **Not reported:** a regex with no `g` flag, such as `/\n/`, which CodeQL does
  report, and a method named in brackets, as `text["replace"]`.

- ❌ Fails:

```ts
const windows = text.replace("\n", "\r\n");
const escaped = text.replace("&", "&amp;");
```

- ✅ Passes:

```ts
const windows = text.replaceAll("\n", "\r\n");
const escaped = text.replaceAll("&", "&amp;");
const renamed = text.replace("name:", "title:");

// eslint-disable-next-line jj-kit/no-first-only-replace -- one `*` per pattern
const file = pattern.replace("*", name);
```
