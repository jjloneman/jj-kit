# jj-kit/test-phase-comments

- One of [`jj-kit-eslint-plugin`](../../README.md#-rules)'s rules, off in
  `recommended`, since only the repo knows which files are its tests;
  `jj-kit-eslint-config` turns it on for the files its `vitest` option names.

- **Reports a test with no comment that marks one of its phases**, such as
  `// Given - a failed entry`, `// When - requeueing it` or
  `// Then - it's pending`.
  - One `Given`, `When` or `Then` is enough, since a test needs only the phases
    that carry meaning.
  - `And`, `Setup` and `Cleanup` are phases too, but not enough alone.
  - Two or more join with a bare slash, as `// Given/When - reading the page`.
  - A line comment or a block counts, anywhere in the test's function.
- **Reports a phase not written as its name, a hyphen and a description**, such
  as a bare `// Given`, `// Given: a page` or `// Given / When - a page`.
  - A comment that opens with the same word but goes on as prose, such as
    `// When the cache is cold, it runs.`, isn't a phase.
- **Reports a phase right under another comment**, and `--fix` adds the blank
  line, unless the phase comes first in its block.
  - Two phases with no code between them often read better joined.
  - [`lines-around-comment`](lines-around-comment.md) reports a phase right
    under code, so turn it on too; `jj-kit-eslint-config` does for TypeScript,
    but not for a `.js` test.
- **A test is a call of `test` or `it` with a function in its arguments.**
  - `only`, `skip`, `todo`, `fails`, `concurrent` and `sequential` count, as do
    `each`, `for`, `skipIf` and `runIf`.
  - So does an import renamed from `test` or `it`, or a variable the file sets
    from one, such as `const dbTest = test.extend({ … })`, with or without a
    cast, as `test.extend({ … }) as DbTest`.
  - It goes by name, so `node:test`'s `test` counts too.
- **It skips what it can't read:**
  - a test whose function is named or wrapped, as in `test("reads", readPage)`;
  - one imported under another name, as in
    `import { dbTest } from "./fixtures.ts"`;
  - one called through a namespace or a choice, as in `vitest.test(…)` or
    `(isCi ? test.skip : test)(…)`.
- **It leaves alone the order of the phases**, since a test may check its
  starting state before it acts, and a phase outside a test, such as in a
  `beforeEach`.
- **Options:** none.
- **With `long-comment-block`**, set that rule's `partitionPattern` to this
  plugin's `PHASE_PATTERN`, or its `--fix` folds three stacked phases into one
  block.

- **To turn it on by hand**, such as for `node:test`:

```ts
import kitPlugin from "@jjloneman/jj-kit-eslint-plugin";
import { defineConfig } from "eslint/config";

export default defineConfig({
  files: ["**/*.test.ts"],
  plugins: { "jj-kit": kitPlugin },
  rules: { "jj-kit/test-phase-comments": "error" },
});
```

- ❌ Fails:

```ts
test("requeues a failed entry", () => {
  const entry = failedEntry();

  requeue(entry);

  expect(entry.status).toBe("pending");
});
```

```ts
test("requeues a failed entry", () => {
  // Given
  const entry = failedEntry();

  // When - requeueing it
  // Then - it's pending
  expect(requeue(entry).status).toBe("pending");
});
```

- ✅ Passes:

```ts
test("requeues a failed entry", () => {
  // Given - a failed entry
  const entry = failedEntry();

  // When - requeueing it
  requeue(entry);

  // Then - it's pending
  expect(entry.status).toBe("pending");
});
```
