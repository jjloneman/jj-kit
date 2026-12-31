import { describe, expect, test } from "vitest";

import { findKitComments } from "./comments.ts";

/** A comment of the kit's, on one line. */
const COMMENT = "<!-- jj-kit-conventions:a b -->";

/** The text `COMMENT` holds. */
const BODY = "jj-kit-conventions:a b";

describe("findKitComments", () => {
  test.each([
    { description: "on one line", text: COMMENT },
    { description: "with no padding", text: `<!--${BODY}-->` },
    {
      description: "broken at each space",
      text: "<!--\njj-kit-conventions:a\nb\n-->",
    },
    {
      description: "with CRLF line endings",
      text: "one\r\n<!--\r\njj-kit-conventions:a\r\n  b\r\n-->\r\n",
    },
    { description: "indented under a bullet", text: `- x\n  ${COMMENT}` },
    { description: "after a byte order mark", text: `\uFEFF${COMMENT}` },
    {
      description: "with a blank line inside",
      text: "<!-- jj-kit-conventions:a\n\n\tb -->",
    },
    { description: "after another comment", text: `<!-- x --> ${COMMENT}` },
    {
      description: "right below prose that names <!--",
      text: `- Open a note with <!-- always.\n${COMMENT}\n`,
    },
    { description: "in a code fence", text: `\`\`\`md\n${COMMENT}\n\`\`\`\n` },
  ])("reads the same words from a comment $description", ({ text }) => {
    // When/Then - the comment is read as one unwrapped line
    expect(findKitComments(text).map(({ body }) => body)).toEqual([BODY]);
  });

  test("gives the offsets a comment starts and ends at", () => {
    // Given - a comment between two lines
    const text = `one\n  ${COMMENT}\ntwo\n`;

    // When - it's found
    const [comment] = findKitComments(text);

    // Then - the offsets hold the whole comment
    expect(text.slice(comment?.start, comment?.end)).toBe(COMMENT);
  });

  test.each([
    { description: "on one line", text: `${COMMENT} ${COMMENT}\n` },
    {
      description: "where the first wraps onto the second's line",
      text: `<!-- jj-kit-conventions:a\nb --> ${COMMENT}\n`,
    },
  ])("reads each of two comments $description", ({ text }) => {
    // When/Then - both count
    expect(findKitComments(text)).toHaveLength(2);
  });

  test.each([
    { description: "another comment", text: "<!-- a -->\n<!-- open" },
    {
      description: "a longer word",
      text: "<!-- jj-kit-conventions-old:off a: b -->\n",
    },
    { description: "one in a code span", text: `Write \`${COMMENT}\` above.` },
    {
      description: "one in a line's second code span",
      text: `Write \`a\` or \`${COMMENT}\`.`,
    },
  ])("skips $description", ({ text }) => {
    // When/Then - none of them is a comment to act on
    expect(findKitComments(text)).toEqual([]);
  });

  test.each([
    { description: "a bullet's text", text: `- one ${COMMENT}\n` },
    { description: "a bullet's marker", text: `- ${COMMENT}\n` },
    { description: "a quote's marker", text: `> ${COMMENT}\n` },
    { description: "a code span", text: `\`b\` ${COMMENT}\n` },
    { description: "a code span with no space", text: `\`b\`${COMMENT}\n` },
    { description: "a stray backtick", text: `- Quote \\\` it. ${COMMENT}\n` },
    {
      description: "an escaped backtick and a code span",
      text: `Quote \\\` or \`x\`${COMMENT}\n`,
    },
    { description: "a comment and text", text: `<!-- x --> b ${COMMENT}\n` },
    { description: "text and a comment", text: `- b <!-- x --> ${COMMENT}\n` },
    { description: "an arrow", text: `- a --> ${COMMENT}\n` },
    { description: "an open comment", text: `<!-- x ${COMMENT}\n` },
  ])("refuses a comment after $description", ({ text }) => {
    // When/Then - it would otherwise be missed with nothing said
    expect(() => findKitComments(text)).toThrow(
      `has ${COMMENT} after other text on line 1; move it`
    );
  });

  test("refuses a comment after a code span that wrapped onto its line", () => {
    // When/Then - the backtick before it closes a span, so it isn't in one
    expect(() => findKitComments(`Run \`a\nb\`${COMMENT}\n`)).toThrow(
      `has ${COMMENT} after other text on line 2; move it`
    );
  });

  test.each([
    { description: "at the end", text: `a\n\n<!-- ${BODY}\n` },
    { description: "above another", text: `a\n\n<!-- ${BODY}\n${COMMENT}\n` },
  ])("refuses a comment that's never closed $description", ({ text }) => {
    // When/Then - the message names its line
    expect(() => findKitComments(text)).toThrow(
      "comment on line 3 that's never closed"
    );
  });
});
