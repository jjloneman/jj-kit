import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

import KIT_PLUGIN, { type KitRules } from "./index.ts";

/** The plugin's folder, the parent of this test's `src/`. */
const PACKAGE_DIR = join(import.meta.dirname, "..");

/** The folder holding one docs page per rule. */
const DOCS_DIR = join(PACKAGE_DIR, "docs", "rules");

/** Where the pages live on GitHub, spelled out to pin the helper's base. */
const DOCS_URL =
  "https://github.com/jjloneman/jj-kit/blob/main/packages/eslint-plugin/docs/rules";

/** The plugin's README, whose rules table links each page. */
const README = readFileSync(join(PACKAGE_DIR, "README.md"), "utf8");

/** A rules table row, its first cell linking the page of the rule it names. */
const TABLE_ROW =
  /^\| \[`(?<name>[a-z0-9-]+)`\]\(docs\/rules\/\k<name>\.md\) /u;

/**
 * The README's rules table rows, each as its rule and its last two cells.
 *
 * - The last two are read from the end, so a `|` in the Reports cell can't
 *   shift them.
 */
const TABLE_ROWS = README.split("\n").flatMap(
  (line): { cells: string[]; name: string }[] => {
    const name = TABLE_ROW.exec(line)?.groups?.name;
    const cells = line.split("|").slice(-3, -1);

    return name ? [{ cells: cells.map((cell) => cell.trim()), name }] : [];
  }
);

/** The plugin's rules, typed as the kit's own so their `meta` is set. */
const KIT_RULES: KitRules = KIT_PLUGIN.rules;

/** Each rule the plugin registers, named for the table tests. */
const RULES = Object.entries(KIT_RULES).map(([name, rule]) => ({
  description: name,
  name,
  rule,
}));

describe("rule docs", () => {
  test.each(RULES)(
    "$description's url names its own page",
    ({ name, rule }) => {
      // Given - the rule as the plugin registers it

      // When - its docs url is read
      const { url } = rule.meta.docs;

      // Then - it's the page for the rule's own key
      expect(url).toBe(`${DOCS_URL}/${name}.md`);
    }
  );

  test.each(RULES)("$description has a page headed with its ID", ({ name }) => {
    // Given - the rule's docs page
    const page = readFileSync(join(DOCS_DIR, `${name}.md`), "utf8");

    // When - its heading is read

    // Then - the page names the rule's ID
    expect(page.startsWith(`# jj-kit/${name}\n`)).toBe(true);
  });

  test.each(RULES)("$description has a row of its own", ({ name, rule }) => {
    // Given - the rule's meta
    const { docs, fixable } = rule.meta;

    // When - the README's rows linking its page are read
    const rows = TABLE_ROWS.filter((row) => row.name === name);

    // Then - there's one, and its recommended and fixable cells match the meta
    expect(rows.map(({ cells }) => cells)).toEqual([
      [docs.recommended ? "Yes" : "No", fixable ? "Yes" : "No"],
    ]);
  });

  test("holds one page per rule and nothing else", () => {
    // Given - the docs folder

    // When - its files are listed
    const files = readdirSync(DOCS_DIR)
      .filter((file) => !file.startsWith("."))
      .toSorted();

    // Then - each is a rule's page, so a renamed rule leaves no orphan;
    // dotfiles, such as Finder's `.DS_Store`, are skipped
    expect(files).toEqual(RULES.map(({ name }) => `${name}.md`).toSorted());
    expect(TABLE_ROWS).toHaveLength(RULES.length);
  });
});
