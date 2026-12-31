import { format } from "prettier";
import { describe, expect, test } from "vitest";

import { computeFile } from "./block.ts";
import { SECTIONS } from "./conventions.ts";
import { END_MARKER, START_MARKER } from "./directives.ts";

/** The most bytes the block may add to a repo's AGENTS.md. */
const BLOCK_LIMIT_BYTES = 4096;

/** How many made-up files the byte-for-byte test tries. */
const RANDOM_FILES = 300;

/** The pieces a made-up file is built from. */
const PIECES = [
  "# Title",
  "",
  "",
  "- a bullet  ",
  "\ttabbed 🐞 text",
  "```md",
  "```",
  "<!-- a note",
  "over two lines -->",
  "text <!-- a note",
  "    ```",
  "[#1]: https://example.com/1",
  START_MARKER,
  "old text",
  END_MARKER,
  "<!-- jj-kit-conventions:off",
  "testing: no tests -->",
];

/**
 * Makes a repeatable random number generator, the mulberry32 algorithm, whose
 * published constants these are.
 *
 * @param seed - Where it starts.
 * @returns A function that gives the next number, from 0 up to 1.
 */
function makeRandom(seed: number): () => number {
  let state = seed;

  return () => {
    state = (state + 0x6d_2b_79_f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);

    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;

    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

/**
 * Splits a text around its block.
 *
 * @param text - The text.
 * @returns What's above the start marker and below the end marker.
 */
function outside(text: string): [above: string, below: string] {
  return [
    text.slice(0, text.indexOf(START_MARKER)),
    text.slice(text.lastIndexOf(END_MARKER) + END_MARKER.length),
  ];
}

describe("computeFile", () => {
  test("adds the first block at the end of the file", () => {
    // When - a file with no block gets one
    const { after, current } = computeFile("# Agents\n\n- a rule\n");

    // Then - it follows the text, one blank line below
    expect(current).toBeUndefined();

    expect(outside(after)[0]).toBe("# Agents\n\n- a rule\n\n");
    expect(after).toContain(`${START_MARKER}\n\n## Shared conventions\n`);
    expect(after.endsWith(`\n\n${END_MARKER}\n`)).toBe(true);
  });

  test("puts the first block above the file's link definitions", () => {
    // Given - definitions in the text and at its end
    const links = "[#1]: https://example.com/1\n\n[^a]: a note\n";
    const above = "# Agents\n\n[mid]: https://example.com\n\nText.\n\n";

    // When - the file gets its block
    const { after } = computeFile(above + links);

    // Then - only the last run of definitions stays below it
    expect(outside(after)).toEqual([above, `\n\n${links}`]);
  });

  test("never splits a paragraph with the first block", () => {
    // Given - a paragraph whose last line reads as a link definition
    const text = "A note on\n[this]: a paragraph.\n";

    // When - the file gets its block
    const { after } = computeFile(text);

    // Then - the block goes below the paragraph
    expect(outside(after)[0]).toBe(`${text}\n`);
  });

  test("never puts the first block inside a comment", () => {
    // Given - a comment whose last line reads as a link definition
    const text =
      "# Agents\n\n<!-- old links\n\n[#1]: https://example.com/1 -->\n";

    // When - the file gets its block
    const { after } = computeFile(text);

    // Then - the block goes below the comment
    expect(outside(after)[0]).toBe(`${text}\n`);
  });

  test.each([
    { above: "", description: "an empty file", text: "" },
    { above: "\uFEFF", description: "only a byte order mark", text: "\uFEFF" },
    { above: "a\n\n", description: "no final line ending", text: "a" },
    { above: "a\r\n\r\n", description: "CRLF line endings", text: "a\r\n" },
    { above: "a\n\n", description: "a blank last line", text: "a\n\n" },
  ])("spaces the first block after $description", ({ above, text }) => {
    // When - the file gets its block
    const { after } = computeFile(text);

    // Then - the block has one blank line above it, or none at the top
    expect(outside(after)[0]).toBe(above);
  });

  test("writes the block in the file's own line endings", () => {
    // When - a CRLF file gets its block
    const { after } = computeFile("# Agents\r\n");

    // Then - no line ends in a bare line feed
    expect(after).not.toMatch(/(?<!\r)\n/u);
  });

  test("replaces an old block where it stands", () => {
    // Given - an older version's block in the middle of a file
    const [above, below] = ["# Agents\n\n", "\n\n## Ours\n"];
    const text = `${above}${START_MARKER}\n\n- old\n\n${END_MARKER}${below}`;

    // When - it's brought up to date
    const { after, current } = computeFile(text);

    // Then - only the block changes
    expect(current).toBe("\n\n- old\n\n");
    expect(after).not.toContain("- old");
    expect(outside(after)).toEqual([above, below]);
  });

  test("leaves out a rule that's switched off, and keeps the comment", () => {
    // Given - a repo with its own branch rule
    const comment =
      "<!-- jj-kit-conventions:off issues/branches:\n  the ticket names it -->";

    // When - the block is written
    const { after, off } = computeFile(
      `${comment}\n\n- **Branches** are T-1.\n`
    );

    // Then - the shared rule is gone and its neighbors stay
    expect(off).toEqual([
      { name: "issues/branches", reason: "the ticket names it" },
    ]);

    expect(after.startsWith(comment)).toBe(true);
    expect(after).not.toContain("**Branches are");
    expect(after).toContain("**Every change of yours has an issue**");
  });

  test.each([
    {
      description: "the section",
      names: ["comments"],
    },
    {
      description: "each of its rules",
      names: [
        "comments/doc-comments",
        "comments/oddities",
        "comments/only-why",
      ],
    },
  ])("drops a section's heading with $description off", ({ names }) => {
    // Given - a comment for each name
    const text = names
      .map((name) => `<!-- jj-kit-conventions:off ${name}: why -->\n`)
      .join("");

    // When - the block is written
    const { expected } = computeFile(text);

    // Then - no bare heading is left
    expect(expected).not.toContain("### Comments");
    expect(expected).toContain("### Testing");
  });

  test("writes a block Prettier leaves as it is, with any rule off", async () => {
    // Given - a file with everything on, and one with each rule off
    const names = SECTIONS.flatMap(({ name, rules }) =>
      rules.map((rule) => `${name}/${rule.name}`)
    );

    const texts = [
      "# Agents\n",
      ...names.map(
        (name) => `# Agents\n\n<!-- jj-kit-conventions:off ${name}: why -->\n`
      ),
    ].map((text) => computeFile(text).after);

    // When - each is formatted as the kit formats Markdown
    const formatted = await Promise.all(
      texts.map((text) =>
        format(text, { parser: "markdown", proseWrap: "always" })
      )
    );

    // Then - nothing moves
    expect(formatted).toEqual(texts);
  });

  test("adds no more than its byte limit", () => {
    // When - the whole block is written
    const { after } = computeFile("");

    // Then - it leaves a repo room for its own rules
    expect(Buffer.byteLength(after)).toBeLessThanOrEqual(BLOCK_LIMIT_BYTES);
  });

  test("keeps every byte outside the block, and changes nothing twice", () => {
    // Given - made-up files, some of which the command refuses
    const random = makeRandom(281);
    let written = 0;

    for (let count = 0; count < RANDOM_FILES; count += 1) {
      const eol = random() < 0.5 ? "\n" : "\r\n";

      const text = Array.from(
        { length: Math.floor(random() * 12) },
        () => PIECES[Math.floor(random() * PIECES.length)]
      ).join(eol);

      let result: ReturnType<typeof computeFile>;

      try {
        result = computeFile(text);
      } catch {
        continue;
      }

      written += 1;

      // When - the file is split around its block
      const { after, current } = result;
      const [above, below] = outside(after);

      // A first block may add blank lines on either side.
      const isFirst = current === undefined;
      const tail = isFirst ? below.trimStart() : below;

      const head = isFirst ? above.slice(0, text.length - tail.length) : above;

      const old = isFirst ? "" : START_MARKER + current + END_MARKER;

      // Then - each side is the file's own, but for those lines
      expect(head + old + tail).toBe(text);
      expect(above.slice(head.length)).toMatch(/^[\r\n]*$/u);

      // Then - a second run has nothing to do
      expect(computeFile(after).after).toBe(after);
    }

    expect(written).toBeGreaterThan(RANDOM_FILES / 10);
  });
});
