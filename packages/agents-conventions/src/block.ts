import { COMMENT_CLOSE, findKitComments } from "./comments.ts";
import { HEADING, INTRO, SECTIONS } from "./conventions.ts";
import {
  END_MARKER,
  type OffRule,
  readDirectives,
  START_MARKER,
} from "./directives.ts";

/** A file as the command would leave it. */
export type Result = {
  /** The file's text with the current block in place. */
  after: string;

  /** The block's text now, or nothing before the first run. */
  current: string | undefined;

  /** The block's text as it should be. */
  expected: string;

  /** Each rule or section the file switches off. */
  off: OffRule[];
};

/** The first line ending in a text. */
const LINE_ENDING = /\r?\n/u;

/**
 * The run of link definitions, and the blank lines among them, at the end,
 * below a blank line, since one right under a paragraph is part of it.
 */
const TRAILING_DEFINITIONS =
  /(?:^|(?<=(?:^|\n)[\t ]*\r?\n))(?:\[[^\]\n]+\]:[^\n]*(?:\n\s*|$))+$/u;

/**
 * Works out a file's text with the shared conventions in it.
 *
 * - Everything outside the block stays byte for byte.
 *
 * - The first block goes at the end of the file, above its link definitions.
 *
 * - The block takes the file's first line ending.
 *
 * @param text - The file's text.
 * @returns The text before and after.
 * @throws When the file's comments can't be read.
 */
export function computeFile(text: string): Result {
  const { block, off } = readDirectives(findKitComments(text));
  const eol = LINE_ENDING.exec(text)?.[0] ?? "\n";
  const expected = ["", "", ...renderLines(off), "", ""].join(eol);

  if (block !== undefined) {
    return {
      after: text.slice(0, block.start) + expected + text.slice(block.end),
      current: text.slice(block.start, block.end),
      expected,
      off,
    };
  }

  const definitions = TRAILING_DEFINITIONS.exec(text)?.[0] ?? "";

  // A comment's last line can read as a definition; the block stays out of it.
  const tail = definitions.includes(COMMENT_CLOSE) ? "" : definitions;
  const head = text.slice(0, text.length - tail.length);

  return {
    after:
      head +
      findGap({ eol, head }) +
      START_MARKER +
      expected +
      END_MARKER +
      eol +
      (tail === "" ? "" : eol) +
      tail,
    current: undefined,
    expected,
    off,
  };
}

/**
 * Finds the line endings that leave one blank line below the text above.
 *
 * @returns The line endings to add, none at the top of the file.
 */
function findGap({
  eol,
  head,
}: {
  /** The file's line ending. */
  eol: string;

  /** The text above the block. */
  head: string;
}): string {
  if (head.trim() === "") {
    return "";
  }

  if (!head.endsWith("\n")) {
    return eol + eol;
  }

  return head.endsWith(eol + eol) ? "" : eol;
}

/**
 * Writes the block's lines, leaving out what's switched off.
 *
 * - A section with no rule left loses its heading too.
 *
 * @param off - What the repo switches off.
 * @returns The lines, without line endings.
 */
function renderLines(off: readonly OffRule[]): string[] {
  const names = new Set(off.map(({ name }) => name));

  const sections = SECTIONS.map(({ heading, name, rules }) => ({
    heading,
    rules: names.has(name)
      ? []
      : rules.filter((rule) => !names.has(`${name}/${rule.name}`)),
  })).filter(({ rules }) => rules.length > 0);

  return [
    `## ${HEADING}`,
    "",
    ...toBullet(INTRO),
    ...sections.flatMap(({ heading, rules }) => [
      "",
      `### ${heading}`,
      "",
      ...rules.flatMap(({ lines }) => toBullet(lines)),
    ]),
  ];
}

/**
 * Writes lines as one Markdown bullet.
 *
 * @param lines - The bullet's lines.
 * @returns The lines, the first after a `- ` and the rest indented under it.
 */
function toBullet(lines: readonly string[]): string[] {
  return lines.map((line, index) => (index === 0 ? "- " : "  ") + line);
}
