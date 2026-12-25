import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

import { readChangelogModule } from "../../lib/src/changeset-config.ts";
import {
  findLabel,
  findLabelErrors,
  isKitFormatter,
  KIT_FORMATTER,
} from "./labels.ts";

/**
 * How many escapes the stalling summary holds: a pattern that tries each
 * backslash two ways doubles its time with every one, so 40 never finish.
 */
const BACKSLASH_PAIRS = 40;

/** The kit formatter's manifest, as far as the check reads it. */
const KIT_MANIFEST = JSON.stringify({ name: KIT_FORMATTER });

/**
 * Makes a reader over fabricated files.
 *
 * @param files - each file's text, by absolute path.
 * @returns a reader that gives `undefined` for any other path.
 */
function reader(
  files: Record<string, string>
): (file: string) => string | undefined {
  return (file) => files[file];
}

describe("findLabel", () => {
  test.each([
    {
      description: "a gitmoji and a bold scope",
      expected: "✨ **git-hooks:**",
      summary: "✨ **git-hooks:** Adds a flag.",
    },
    {
      description: "a gitmoji and a bold scope with no space between",
      expected: "✨**git-hooks:**",
      summary: "✨**git-hooks:** Adds a flag.",
    },
    {
      description: "a bold scope alone",
      expected: "**git-hooks:**",
      summary: "**git-hooks:** Adds a flag.",
    },
    {
      description: "a bold scope with its colon outside",
      expected: "**git-hooks**:",
      summary: "**git-hooks**: Adds a flag.",
    },
    {
      description: "the breaking marker",
      expected: "**Breaking:**",
      summary: "**Breaking:** Drops a flag.",
    },
    {
      description: "any other bold word with a colon",
      expected: "**Note:**",
      summary: "**Note:** Read this first.",
    },
    {
      description: "a gitmoji alone, without the space after it",
      expected: "✨",
      summary: "✨ Adds a flag.",
    },
    {
      description: "a gitmoji with a variation selector",
      expected: "🏗️ **repo:**",
      summary: "🏗️ **repo:** Moves a file.",
    },
    {
      description: "a gitmoji joined to another",
      expected: "🧑‍💻",
      summary: "🧑‍💻 Adds a flag.",
    },
    {
      description: "a run of gitmoji, whole",
      expected: "✨✨ 🔧 **x:**",
      summary: "✨✨ 🔧 **x:** Adds a flag.",
    },
    {
      description: "a label followed by later lines",
      expected: "🔧 **ci:**",
      summary: "🔧 **ci:** Fixes a job.\n\nMore about it.",
    },
    {
      description: "a scope with an escaped asterisk",
      expected: "**\\*:**",
      summary: "**\\*:** Fixes every package.",
    },
    {
      description: "a scope whose colon is escaped",
      expected: "**scope\\:**",
      summary: "**scope\\:** Adds a flag.",
    },
    {
      description: "a scope that ends in an escaped backslash",
      expected: "**a\\\\:**",
      summary: "**a\\\\:** Adds a flag.",
    },
    {
      description: "a gitmoji alone, when bold text opens a later line",
      expected: "✨",
      summary: "✨\n\n**Note:** Read this first.",
    },
    {
      description: "a gitmoji alone, when another opens the next line",
      expected: "✨",
      summary: "✨\n🔧 Fixes a job.",
    },
  ])("finds $description", ({ expected, summary }) => {
    // Given - a summary that opens with a label.

    // When - the label is looked for.
    const label = findLabel(summary);

    // Then - it's the label alone.
    expect(label).toBe(expected);
  });

  test.each([
    { description: "an empty summary", summary: "" },
    { description: "a plain summary", summary: "Adds a flag." },
    {
      description: "bold text with no colon",
      summary: "**Removed** the old flag.",
    },
    {
      description: "bold text whose colon comes later",
      summary: "**Removed** the old flag: it did nothing.",
    },
    {
      description: "a label after other text",
      summary: "Adds ✨ **git-hooks:** to the docs.",
    },
    {
      description: "a label on a later line",
      summary: "Adds a flag.\n\n✨ **git-hooks:** and more.",
    },
    {
      description: "a bold label that runs past the first line",
      summary: "**Adds a flag\nnamed x:** to the hook.",
    },
    {
      description: "bold text with many backslashes, without stalling",
      summary: `**${String.raw`\a`.repeat(BACKSLASH_PAIRS)} and more`,
    },
    { description: "a code span", summary: "`--okf` names the command." },
    {
      description: "a pasted PR title, which isn't caught",
      summary: "feat(git-hooks): ✨ add a flag",
    },
    {
      description: "an underscore label, which isn't caught",
      summary: "__git-hooks:__ Adds a flag.",
    },
    {
      description: "a gitmoji shortcode, which isn't caught",
      summary: ":sparkles: **git-hooks:** Adds a flag.",
    },
    {
      description: "a label behind a list marker, which isn't caught",
      summary: "- ✨ **git-hooks:** Adds a flag.",
    },
  ])("finds none in $description", ({ summary }) => {
    // Given - a summary that opens with no label the check knows.

    // When - the label is looked for.
    const label = findLabel(summary);

    // Then - there's none.
    expect(label).toBeUndefined();
  });
});

describe("findLabelErrors", () => {
  test("names each labeled changeset's file and label", () => {
    // Given - a labeled changeset, an empty one, and a labeled pre-release
    // one, whose id holds its folder.
    const changesets = [
      { id: "brave-cats", releases: [], summary: "✨ **a:** Adds a flag." },
      { id: "calm-dogs", releases: [], summary: "" },
      { id: "pre/odd-owls", releases: [], summary: "🔧 Fixes a flag." },
    ];

    // When - the errors are listed.
    const errors = findLabelErrors(changesets);

    // Then - each labeled one has an error, and the empty one none.
    expect(errors).toStrictEqual([
      "`.changeset/brave-cats.md`'s summary opens with `✨ **a:**`. Delete " +
        "that: the changelog formatter adds the gitmoji, the scope and " +
        "`**Breaking:**` itself, from the subject of the commit that adds " +
        "the changeset, the PR's title when it's squash-merged, where a `!` " +
        "marks a breaking change.",
      "`.changeset/pre/odd-owls.md`'s summary opens with `🔧`. Delete " +
        "that: the changelog formatter adds the gitmoji, the scope and " +
        "`**Breaking:**` itself, from the subject of the commit that adds " +
        "the changeset, the PR's title when it's squash-merged, where a `!` " +
        "marks a breaking change.",
    ]);
  });
});

describe("isKitFormatter", () => {
  test.each([
    {
      description: "the package's name",
      expected: true,
      files: {},
      formatter: KIT_FORMATTER,
    },
    {
      description: "a file inside the package",
      expected: true,
      files: {},
      formatter: `${KIT_FORMATTER}/dist/index.js`,
    },
    {
      description: "another package",
      expected: false,
      files: {},
      formatter: "@changesets/cli/changelog",
    },
    {
      description: "a package whose name only starts the same",
      expected: false,
      files: {},
      formatter: `${KIT_FORMATTER}-fork`,
    },
    {
      description: "an absolute path, even into the formatter",
      expected: false,
      files: { "/repo/packages/changelog/package.json": KIT_MANIFEST },
      formatter: "/repo/packages/changelog/src/index.ts",
    },
    {
      description: "a path into the formatter's source",
      expected: true,
      files: { "/repo/packages/changelog/package.json": KIT_MANIFEST },
      formatter: "../packages/changelog/src/index.ts",
    },
    {
      description: "a path into another package",
      expected: false,
      files: { "/repo/packages/other/package.json": '{"name":"@acme/other"}' },
      formatter: "../packages/other/src/index.ts",
    },
    {
      description: "a path whose nearest manifest is another package's",
      expected: false,
      files: {
        "/repo/packages/changelog/package.json": KIT_MANIFEST,
        "/repo/packages/changelog/src/package.json": '{"type":"module"}',
      },
      formatter: "../packages/changelog/src/index.ts",
    },
    {
      description: "a path beside the config, under the root's manifest",
      expected: false,
      files: { "/repo/package.json": '{"name":"widgets"}' },
      formatter: "./changelog.mjs",
    },
    {
      description: "a path in a repo that is the formatter",
      expected: true,
      files: { "/repo/package.json": KIT_MANIFEST },
      formatter: "../src/index.ts",
    },
    {
      description: "a path with no manifest above it",
      expected: false,
      files: {},
      formatter: "../packages/changelog/src/index.ts",
    },
    {
      description: "a path whose manifest doesn't parse",
      expected: false,
      files: { "/repo/packages/changelog/package.json": "{" },
      formatter: "../packages/changelog/src/index.ts",
    },
    {
      description: "a path whose manifest isn't an object",
      expected: false,
      files: { "/repo/packages/changelog/package.json": "null" },
      formatter: "../packages/changelog/src/index.ts",
    },
    {
      description: "a path out of the repo, even into the formatter",
      expected: false,
      files: { "/elsewhere/package.json": KIT_MANIFEST },
      formatter: "../../elsewhere/src/index.ts",
    },
    {
      description: "a path to the folder above the repo",
      expected: false,
      files: { "/package.json": KIT_MANIFEST },
      formatter: "../../index.ts",
    },
  ])("$description: $expected", ({ expected, files, formatter }) => {
    // Given - the module a config's `changelog` names, and the repo's files.

    // When - it's compared with the kit's formatter.
    const isKit = isKitFormatter({
      formatter,
      readFile: reader(files),
      root: "/repo",
    });

    // Then - only the kit's formatter, by name or by a path inside the repo.
    expect(isKit).toBe(expected);
  });

  test("finds the kit's formatter in jj-kit's own config", () => {
    // Given - this repo's real Changesets config, which names the formatter
    // by the path to its source.
    const root = path.resolve(import.meta.dirname, "../../..");

    const formatter = readChangelogModule(
      readFileSync(path.join(root, ".changeset/config.json"), "utf8")
    );

    // When - it's compared with the kit's formatter.
    const isKit = isKitFormatter({
      formatter: formatter ?? "",
      readFile: (file) => {
        try {
          return readFileSync(file, "utf8");
        } catch {
          return undefined;
        }
      },
      root,
    });

    // Then - jj-kit checks its own changesets.
    expect(isKit).toBe(true);
  });
});
