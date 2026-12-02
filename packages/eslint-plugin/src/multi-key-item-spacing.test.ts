import { RuleTester } from "eslint";
import ymlPlugin from "eslint-plugin-yml";
import { describe, test } from "vitest";

import { MULTI_KEY_ITEM_SPACING } from "./multi-key-item-spacing.ts";

/*
 * RuleTester calls `describe` and `it` itself, so hand it Vitest's.
 *
 * - The cases parse as YAML through eslint-plugin-yml's language, as a repo's
 *   YAML does under its flat configs.
 */
RuleTester.describe = describe;
RuleTester.it = test;
RuleTester.itOnly = test.only;

/** Runs the rule's cases, one Vitest test each, as YAML. */
const RULE_TESTER = new RuleTester({
  language: "yml/yaml",
  plugins: { yml: ymlPlugin },
});

/**
 * Joins lines into a YAML file with a final line break.
 *
 * @param lines - the file's lines.
 * @returns the file's text.
 */
function yaml(...lines: string[]): string {
  return [...lines, ""].join("\n");
}

RULE_TESTER.run("multi-key-item-spacing", MULTI_KEY_ITEM_SPACING, {
  invalid: [
    {
      code: yaml("- a: 1", "  b: 2", "- c: 1"),
      errors: [{ column: 3, line: 3, messageId: "blank" }],
      name: "a multi-key item above a single-key one",
      output: yaml("- a: 1", "  b: 2", "", "- c: 1"),
    },
    {
      code: yaml("- c: 1", "- a: 1", "  b: 2"),
      errors: [{ line: 2, messageId: "blank" }],
      name: "a single-key item above a multi-key one",
      output: yaml("- c: 1", "", "- a: 1", "  b: 2"),
    },
    {
      code: yaml("- a: 1", "  b: 2", "- c: 1", "  d: 2", "- e: 1", "  f: 2"),
      errors: [
        { line: 3, messageId: "blank" },
        { line: 5, messageId: "blank" },
      ],
      name: "three multi-key items, each gap reported",
      output: yaml(
        "- a: 1",
        "  b: 2",
        "",
        "- c: 1",
        "  d: 2",
        "",
        "- e: 1",
        "  f: 2"
      ),
    },
    {
      code: yaml(
        "steps:",
        "  - name: a",
        "    run: |",
        "      echo hi",
        "  - uses: x"
      ),
      errors: [{ column: 5, line: 5, messageId: "blank" }],
      name: "a step ending in a block scalar, nested under a key",
      output: yaml(
        "steps:",
        "  - name: a",
        "    run: |",
        "      echo hi",
        "",
        "  - uses: x"
      ),
    },
    {
      code: yaml("- a: 1", "  b: 2", "# about c", "- c: 1"),
      errors: [{ line: 4, messageId: "blank" }],
      name: "a comment leading the next item, the blank going above it",
      output: yaml("- a: 1", "  b: 2", "", "# about c", "- c: 1"),
    },
    {
      code: yaml("- a: 1", "  b: 2", "  # about b", "- c: 1"),
      errors: [{ line: 4, messageId: "blank" }],
      name: "a comment indented inside the earlier item, the blank below it",
      output: yaml("- a: 1", "  b: 2", "  # about b", "", "- c: 1"),
    },
    {
      code: yaml("- a: 1", "  b: 2", "  # about b", "# about c", "- c: 1"),
      errors: [{ line: 5, messageId: "blank" }],
      name: "a comment on each item, the blank between them",
      output: yaml(
        "- a: 1",
        "  b: 2",
        "  # about b",
        "",
        "# about c",
        "- c: 1"
      ),
    },
    {
      code: yaml("- a: 1", "  b: 2", "-", "  c: 1"),
      errors: [{ line: 4, messageId: "blank" }],
      name: "an item on the line after its dash, the blank above the dash",
      output: yaml("- a: 1", "  b: 2", "", "-", "  c: 1"),
    },
    {
      code: yaml("- &x", "  a: 1", "  b: 2", "- !!map", "  c: 1"),
      errors: [{ line: 4, messageId: "blank" }],
      name: "an anchored multi-key item above a tagged one",
      output: yaml("- &x", "  a: 1", "  b: 2", "", "- !!map", "  c: 1"),
    },
    {
      code: yaml("- { a: 1, b: 2 }", "- c"),
      errors: [{ line: 2, messageId: "blank" }],
      name: "a flow mapping with two keys",
      output: yaml("- { a: 1, b: 2 }", "", "- c"),
    },
    {
      code: yaml("- <<: *base", "  a: 1", "- c"),
      errors: [{ line: 3, messageId: "blank" }],
      name: "a merge key beside another key",
      output: yaml("- <<: *base", "  a: 1", "", "- c"),
    },
    {
      code: yaml("- - a: 1", "    b: 2", "  - c"),
      errors: [{ line: 3, messageId: "blank" }],
      name: "a list inside a list item",
      output: yaml("- - a: 1", "    b: 2", "", "  - c"),
    },
    {
      code: yaml("- a: 1", "  b: 2", "- *x"),
      errors: [{ line: 3, messageId: "blank" }],
      name: "a multi-key item above an alias",
      output: yaml("- a: 1", "  b: 2", "", "- *x"),
    },
    {
      code: "- a: 1\r\n  b: 2\r\n- c: 1\r\n",
      errors: [{ line: 3, messageId: "blank" }],
      name: "CRLF line endings, copied by the fix",
      output: "- a: 1\r\n  b: 2\r\n\r\n- c: 1\r\n",
    },
    {
      code: yaml("- a: 1", "---", "- a: 1", "  b: 2", "- c"),
      errors: [{ line: 5, messageId: "blank" }],
      name: "the second of two documents",
      output: yaml("- a: 1", "---", "- a: 1", "  b: 2", "", "- c"),
    },
    {
      code: yaml("- a: 1", "  b: |+", "    q", "- c"),
      errors: [{ line: 4, messageId: "blank" }],
      name: "a keep-chomping scalar with no blank after it, left unfixed",
      output: null,
    },
    {
      code: yaml("- a: 1", "  b: |+", "    q", "  # about b", "- c"),
      errors: [{ line: 5, messageId: "blank" }],
      name: "a keep-chomping scalar ended by a comment, fixed below it",
      output: yaml("- a: 1", "  b: |+", "    q", "  # about b", "", "- c"),
    },
    {
      code: yaml("- a: 1", "  b: |+", "    q", "# about c", "- c"),
      errors: [{ line: 5, messageId: "blank" }],
      name: "a keep-chomping scalar and a comment on the next item, unfixed",
      output: null,
    },
    {
      code: yaml("- a: 1", "  b: 2", "-", "", "  c: 1"),
      errors: [{ line: 5, messageId: "blank" }],
      name: "a blank line below a lone dash, not above it",
      output: yaml("- a: 1", "  b: 2", "", "-", "", "  c: 1"),
    },
    {
      code: yaml(
        "a:",
        "    - b: 1",
        "      c: 2",
        "    -",
        "  # -- note",
        "",
        "      d: 1"
      ),
      errors: [{ line: 7, messageId: "blank" }],
      name: "a comment with a dash at the list's column, not a dash line",
      output: yaml(
        "a:",
        "    - b: 1",
        "      c: 2",
        "",
        "    -",
        "  # -- note",
        "",
        "      d: 1"
      ),
    },
    {
      code: yaml(
        "steps:",
        "  - name: a",
        "    run: b",
        "    # about a",
        "  # about c",
        "  - name: c",
        "    run: d"
      ),
      errors: [{ line: 6, messageId: "blank" }],
      name: "comments on each item of a nested list, the blank between them",
      output: yaml(
        "steps:",
        "  - name: a",
        "    run: b",
        "    # about a",
        "",
        "  # about c",
        "  - name: c",
        "    run: d"
      ),
    },
    {
      code: yaml("- a: |+", "    q", "  b: 1", "- c"),
      errors: [{ line: 4, messageId: "blank" }],
      name: "a keep-chomping scalar partway through the item",
      output: yaml("- a: |+", "    q", "  b: 1", "", "- c"),
    },
  ],
  valid: [
    {
      code: yaml("- uses: a", "- uses: b", "- run: c"),
      name: "single-key items sitting together",
    },
    {
      code: yaml("- a: 1", "  b: 2", "", "- c: 1", "- d: 1"),
      name: "a multi-key item spaced from its neighbor",
    },
    {
      code: yaml("- uses: a", "", "- uses: b"),
      name: "single-key items with a blank line between them",
    },
    {
      code: yaml("- a: 1", "  b: 2", "", "# about c", "- c: 1"),
      name: "a blank line above a comment",
    },
    {
      code: yaml("- a: 1", "  b: 2", "# about c", "", "- c: 1"),
      name: "a blank line below a comment",
    },
    {
      code: yaml("- a: 1", "  b: 2", "  ", "- c: 1"),
      name: "a line of spaces as the blank line",
    },
    { code: yaml("- a: 1", "  b: 2"), name: "a lone multi-key item" },
    {
      code: yaml("list: [{ a: 1, b: 2 }, { c: 1, d: 2 }]"),
      name: "a flow sequence of multi-key mappings",
    },
    {
      code: yaml("- a: 1", "  b: 2", "-", "- c: 1", "  d: 2"),
      name: "an empty item between two multi-key ones, with no position",
    },
    { code: yaml("- *x", "- *y"), name: "two aliases" },
    { code: yaml("- &x", "- c"), name: "an anchor that marks nothing" },
    {
      code: yaml("- a: 1", "  b: |+", "    q", "", "- c"),
      name: "a keep-chomping scalar's trailing blank line",
    },
    {
      code: yaml("- a: 1", "  b: |", "    q", "", "- c"),
      name: "a clipped block scalar, then a blank line",
    },
    { code: yaml("a: 1", "b: 2"), name: "a mapping with no list" },
  ],
});
