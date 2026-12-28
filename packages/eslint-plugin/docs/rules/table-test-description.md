# jj-kit/table-test-description

- One of [`jj-kit-eslint-plugin`](../../README.md#-rules)'s rules, off in
  `recommended`, since only the repo knows which files are its tests;
  `jj-kit-eslint-config` turns it on for the files its `vitest` option names.

- **Reports a table test whose title has no `$description`**, such as
  `test.each(rows)("reads $status", …)`, so each row says what it is and a
  failure reads as a sentence.
  - A table of plain values is reported too, as
    `test.each(["a", "b"])("reads %s", …)` is: give it rows such as
    `{ description: "a" }`.
  - The title may hold more, as `"reads $description: $isTaken"` does.
  - Vitest reads a letter, a digit, `_`, `$` or a full stop after a key as part
    of it, so `$descriptions` and `$description.` name other keys, which print
    `undefined`; `$description's` and `$description:` are fine.
  - Vitest reads `%$` as the row's number, so `100%$description` holds no key;
    write `100% $description`, with a space.
- **Reports each row with no `description`**, once the title asks for one, when
  the table is written in place, since Vitest would name it `undefined`.
  - A row that's a list is read by its first item, and a template table by its
    first line's columns, as Vitest reads them.
- **A table is a call of `test`, `it`, `describe` or `suite` through `each` or
  `for`**, with a list or a template.
  - Modifiers such as `only`, `skipIf` and `concurrent` may come between, as in
    `describe.skipIf(isCi).each(rows)(…)`.
  - An import renamed from one of them counts, as does a variable the file sets
    from one, such as `const dbTest = test.extend({ … })`.
  - `test.describe` and `test.suite` count as `describe`.
  - It goes by name, so another runner's `test.each` counts too.
- **It skips what it can't read:**
  - a title that's a variable, or a template or `+` that holds one, unless the
    rest has `$description`;
  - rows held in a variable or built by a call, and a row with a spread or a
    computed key;
  - a table called through a variable, as in `const each = test.each(rows)`, a
    namespace, as in `vitest.test.each(rows)`, or a choice, as in
    `(isCi ? test.skip : test).each(rows)`.
- **Vitest cuts a `$description` past 40 characters**, unless the repo sets
  `test.taskTitleValueFormatTruncate`, so keep each short.
- **Options:** none.

- **To turn it on by hand:**

```ts
import kitPlugin from "@jjloneman/jj-kit-eslint-plugin";
import { defineConfig } from "eslint/config";

export default defineConfig({
  files: ["**/*.test.ts"],
  plugins: { "jj-kit": kitPlugin },
  rules: { "jj-kit/table-test-description": "error" },
});
```

- ❌ Fails:

```ts
test.each([
  { isRetried: true, status: 503 },
  { isRetried: false, status: 404 },
])("handles $status", ({ isRetried, status }) => {
  expect(shouldRetry(status)).toBe(isRetried);
});
```

```ts
test.each([
  { description: "a busy server", isRetried: true, status: 503 },
  { isRetried: false, status: 404 },
])("handles $description", ({ isRetried, status }) => {
  expect(shouldRetry(status)).toBe(isRetried);
});
```

- ✅ Passes:

```ts
test.each([
  { description: "a busy server", isRetried: true, status: 503 },
  { description: "a missing page", isRetried: false, status: 404 },
])("handles $description", ({ isRetried, status }) => {
  expect(shouldRetry(status)).toBe(isRetried);
});
```
