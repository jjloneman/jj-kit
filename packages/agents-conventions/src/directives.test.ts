import { describe, expect, test } from "vitest";

import { findKitComments } from "./comments.ts";
import {
  type Directives,
  END_MARKER,
  readDirectives,
  START_MARKER,
} from "./directives.ts";

/** An `off` comment on one line. */
const OFF = "<!-- jj-kit-conventions:off issues/branches: the ticket: T-12 -->";

/** What `OFF` switches off. */
const OFF_RULE = { name: "issues/branches", reason: "the ticket: T-12" };

/** An empty block. */
const BLOCK = `${START_MARKER}\n${END_MARKER}\n`;

/**
 * Finds every place a comment could wrap: each space, and each side of the
 * colons and the slash.
 *
 * @param text - The comment.
 * @returns The offsets, each with how many characters a break there replaces.
 */
function findBreaks(text: string): { at: number; replaces: number }[] {
  return [...text.matchAll(/ |(?<=[:/])(?=\S)|(?<=\S)(?=[:/])/gu)].map(
    ({ 0: match, index }) => ({ at: index, replaces: match.length })
  );
}

/**
 * Reads a text's comments.
 *
 * @param text - The text.
 * @returns The directives.
 */
function read(text: string): Directives {
  return readDirectives(findKitComments(text));
}

describe("readDirectives", () => {
  test("reads an off comment's name, and its reason past the first colon", () => {
    // When/Then - the reason keeps its own colon
    expect(read(OFF)).toEqual({ block: undefined, off: [OFF_RULE] });
  });

  test.each([
    { description: "a line break", gap: "\n" },
    { description: "a CRLF line break", gap: "\r\n" },
    { description: "a break and an indent", gap: "\n     " },
    { description: "spaces around a break", gap: "  \n\t" },
  ])("reads an off comment split by $description anywhere", ({ gap }) => {
    // Given - the comment broken at each place it could wrap before its reason
    const name = OFF.indexOf("the");
    const breaks = findBreaks(OFF.slice(0, name));

    const split = breaks.map(
      ({ at, replaces }) => OFF.slice(0, at) + gap + OFF.slice(at + replaces)
    );

    // Given - and broken at all of its spaces at once
    split.push(OFF.replaceAll(" ", gap));

    // When - each one is read
    const found = split.map((text) => read(text).off);

    // Then - each gives the same name and reason
    expect(split.length).toBeGreaterThan(breaks.length);
    expect(found).toEqual(split.map(() => [OFF_RULE]));
  });

  test("reads a whole section switched off", () => {
    // When/Then - the name has no rule
    expect(
      read("<!-- jj-kit-conventions:off testing: no tests -->").off
    ).toEqual([{ name: "testing", reason: "no tests" }]);
  });

  test("finds the block between wrapped markers", () => {
    // Given - markers broken over lines, as an editor might leave them
    const start = "<!--\njj-kit-conventions:start\n-->";
    const text = `${start}\nbody\n<!-- jj-kit-conventions:\nend -->\n`;

    // When - they're read
    const { block } = read(text);

    // Then - the block is what sits between them
    expect(text.slice(block?.start, block?.end)).toBe("\nbody\n");
  });

  test.each([
    {
      description: "a misspelled keyword",
      problem: /which isn't <!-- jj-kit-conventions:start/u,
      text: "<!-- jj-kit-conventions:of testing: no -->",
    },
    {
      description: "a missing colon",
      problem: /which isn't <!-- jj-kit-conventions:start/u,
      text: "<!-- jj-kit-conventions off testing -->",
    },
    {
      description: "an off comment with no reason",
      problem: /off comment for issues\/branches with no reason/u,
      text: "<!-- jj-kit-conventions:off issues/branches -->",
    },
    {
      description: "an off comment with a blank reason",
      problem: /off comment for testing with no reason/u,
      text: "<!-- jj-kit-conventions:off testing: -->",
    },
    {
      description: "an off comment with no name",
      problem: /off comment with no reason/u,
      text: "<!-- jj-kit-conventions:off -->",
    },
    {
      description: "an unknown name",
      problem: /"issues\/branch", which isn't a shared rule/u,
      text: "<!-- jj-kit-conventions:off issues/branch: why -->",
    },
    {
      description: "a name with a space in it",
      problem: /"issues branches", which isn't a shared rule/u,
      text: "<!-- jj-kit-conventions:off issues branches: why -->",
    },
    {
      description: "a rule switched off twice",
      problem: /switches issues\/branches off twice/u,
      text: `${OFF}\n${OFF}`,
    },
    {
      description: "a rule whose section is off too",
      problem: /switches issues\/branches off, though all of issues is off/u,
      text: `${OFF}\n<!-- jj-kit-conventions:off issues: why -->`,
    },
    {
      description: "an off comment inside the block",
      problem: /inside the shared block/u,
      text: `${START_MARKER}\n${OFF}\n${END_MARKER}`,
    },
    {
      description: "a start marker alone",
      problem: /needs one/u,
      text: START_MARKER,
    },
    {
      description: "an end marker alone",
      problem: /needs one/u,
      text: END_MARKER,
    },
    {
      description: "markers out of order",
      problem: /needs one/u,
      text: `${END_MARKER}\n${START_MARKER}`,
    },
    {
      description: "a second start marker",
      problem: /needs one/u,
      text: `${START_MARKER}\n${BLOCK}`,
    },
    {
      description: "a second end marker",
      problem: /needs one/u,
      text: `${BLOCK}${END_MARKER}`,
    },
  ])("refuses $description", ({ problem, text }) => {
    // When/Then - the message says what's wrong
    expect(() => read(text)).toThrow(problem);
  });

  test("takes off comments above and below the block", () => {
    // Given - one on each side
    const text = `${OFF}\n${BLOCK}<!-- jj-kit-conventions:off testing: no -->`;

    // When/Then - both count
    expect(read(text).off.map(({ name }) => name)).toEqual([
      "issues/branches",
      "testing",
    ]);
  });
});
