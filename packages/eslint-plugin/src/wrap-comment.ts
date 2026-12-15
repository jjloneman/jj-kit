import type { SourceCode } from "eslint";

import { isNextLineDirective } from "./header-comment-spacing.ts";
import { isLineDirective } from "./long-comment-block.ts";

/**
 * The last character of a `//` comment that most likely holds commented-out
 * code, which a wrap would cut in two.
 */
const CODE_ENDING = /[;,{}([]$/u;

/** A code span, which holds at least one character. */
const CODE_SPAN = /`[^`]+`/gu;

/** A doc comment's opening, with the space its text starts after. */
const DOC_OPENING = "/** ";

/** A one-line block's closing, with the space its text ends before. */
const DOC_CLOSING = " */";

/** The tag a doc comment's fix puts on a line of its own. */
const EXAMPLE_TAG = " @example ";

/** Every line break ESLint counts when it numbers lines. */
const LINE_BREAK = /\r\n|[\n\r\u2028\u2029]/u;

/** A `//` comment's opening, with the space its text starts after. */
const LINE_OPENING = "// ";

/**
 * Text that Markdown reads as more than prose at the start of a line: a
 * bullet, a rule or a heading's underline, a heading, a quote, a table row, an
 * HTML tag, a `~~~` fence or a numbered item.
 */
const MARKDOWN_BLOCK = new RegExp(
  [
    String.raw`^(?:[-+*=_]+(?: |$)|#{1,6}(?: |$)|[>|<]|~{3}`,
    String.raw`|\d{1,9}[.)](?: |$))`,
  ].join(""),
  "u"
);

/**
 * A directive that isn't one of `isLineDirective`'s, whose tool reads it only
 * to its line's end, so a wrap would cut it short: cspell's, found anywhere in
 * a comment, by its own `InDocSettings.ts` patterns, or a type test's, such as
 * `$ExpectType`.
 */
const ONE_LINE_DIRECTIVE =
  /\b(?:spell-?checker:|c?spell:|LocalWords)|^\$Expect/iu;

/** Any whitespace but a plain space: a tab, a no-break space, a line break. */
const OTHER_SPACE = /[^\S ]/u;

/** How wide a wrapped line's `// ` or ` * ` is, after the indent. */
const PREFIX_WIDTH = 3;

/**
 * A word no wrap can split: a run of non-space characters, where a code span,
 * with anything touching it, counts as one, since TSDoc rejects a code span
 * split across lines; a lone backtick is plain text.
 */
const WORD = /(?:`[^`]*`|\S)+/gu;

/**
 * A comment as ESLint hands it back, named through `SourceCode` so the plugin
 * needs no `@types/estree` of its own.
 */
type Comment = ReturnType<SourceCode["getAllComments"]>[number];

/**
 * Counts a text's columns as the kit's other rules do: one per code point,
 * with a tab as one.
 *
 * @param text - the text to measure.
 * @returns its width in columns.
 */
export function widthOf(text: string): number {
  return Array.from(text).length;
}

/**
 * Splits a text into the words no wrap can split, by `WORD`.
 *
 * @param text - the text to split.
 * @returns each word's match, with its index.
 */
export function wordsOf(text: string): RegExpExecArray[] {
  return Array.from(text.matchAll(WORD));
}

/**
 * Wraps a one-line comment past the column limit, when that takes no judgment.
 *
 * - A `/** … *\/` comment of plain prose becomes a starred block, with one
 *   trailing `@example`, if any, on its own line under a blank one.
 *
 * - A `//` comment goes onto a second `//` line, when two are enough, since
 *   `long-comment-block` reports three.
 *
 * - Anything a break could change the meaning of gets no wrap, such as a
 *   `{@link}`, which TypeScript stops reading once it's split, or a line that
 *   would open as a Markdown bullet or a tool's directive.
 *
 * - It breaks only at plain spaces, and every line it writes passes
 *   `max-comment-length`: one past the limit holds a single word, which no
 *   wrap could shorten.
 *
 * @returns the text to put in the comment's place, its first line without the
 *   indent already there, or `undefined` when it's left to wrap by hand.
 */
export function wrapComment({
  comment,
  max,
  sourceCode,
}: {
  /** The comment, which runs past the limit. */
  comment: Comment;

  /** The last column a comment may end at. */
  max: number;

  /** The file the comment sits in. */
  sourceCode: SourceCode;
}): string | undefined {
  const text = sourceCode.getText(comment);

  // A line break is one too, so what's left is on one line.
  if (OTHER_SPACE.test(text)) {
    return undefined;
  }

  const { end, start } = sourceCode.getLoc(comment);
  const line = sourceCode.lines.slice(start.line - 1, end.line).join("");
  const indent = line.slice(0, start.column);
  const room = max - widthOf(indent) - PREFIX_WIDTH;

  if (
    `${indent}${line.slice(end.column)}`.trim() !== "" ||
    room < 1 ||
    isJson(sourceCode) ||
    hasTyingNeighbor({ comment, sourceCode })
  ) {
    return undefined;
  }

  const wrapped = wrapLine({ room, text }) ?? wrapDoc({ room, text });

  return wrapped?.join(`${lineBreakAfter({ comment, sourceCode })}${indent}`);
}

/**
 * Blanks out a text's code spans, keeping its length, so a search for a tag
 * finds only those outside one.
 *
 * @param text - the text to read.
 * @returns the text, or `undefined` when its backticks don't pair up as plain
 *   code spans.
 */
function blankCodeSpans(text: string): string | undefined {
  const blanked = text.replace(CODE_SPAN, (span) => "x".repeat(span.length));

  return blanked.includes("`") ? undefined : blanked;
}

/**
 * Whether the line above or below a comment ties it to one line: a `//`
 * comment beside a `//` one, which may be one paragraph, or a directive above
 * that covers only the next line.
 *
 * @returns whether the comment has such a neighbor.
 */
function hasTyingNeighbor({
  comment,
  sourceCode,
}: {
  /** The comment, alone on its line. */
  comment: Comment;

  /** The file the comment sits in. */
  sourceCode: SourceCode;
}): boolean {
  const { line } = sourceCode.getLoc(comment).start;
  const after = sourceCode.getTokenAfter(comment, { includeComments: true });
  const before = sourceCode.getTokenBefore(comment, { includeComments: true });
  const isLine = comment.type === "Line";

  if (
    isLine &&
    after?.type === "Line" &&
    sourceCode.getLoc(after).start.line === line + 1
  ) {
    return true;
  }

  return (
    before !== null &&
    (before.type === "Line" || before.type === "Block") &&
    sourceCode.getLoc(before).end.line === line - 1 &&
    ((isLine && before.type === "Line") || isNextLineDirective(before.value))
  );
}

/**
 * Whether a file is JSON of any kind, by the `isJSON` flag
 * `jsonc-eslint-parser` sets, whose `//` comment is often a commented-out
 * setting.
 *
 * @param sourceCode - the file.
 * @returns whether it's JSON.
 */
function isJson(sourceCode: SourceCode): boolean {
  return (sourceCode.parserServices as { isJSON?: unknown }).isJSON === true;
}

/**
 * Finds the line break a wrapped comment's new lines take: the one that ends
 * its line, or at the end of a file, the file's first.
 *
 * @returns the line break, a line feed in a file with none.
 */
function lineBreakAfter({
  comment,
  sourceCode,
}: {
  /** The comment, alone on its line. */
  comment: Comment;

  /** The file the comment sits in. */
  sourceCode: SourceCode;
}): string {
  const { text } = sourceCode;
  const [, end] = sourceCode.getRange(comment);
  const found = LINE_BREAK.exec(text.slice(end)) ?? LINE_BREAK.exec(text);

  return found?.[0] ?? "\n";
}

/**
 * Whether a line of a comment's text would be read as more than prose: as a
 * Markdown block, a tag, or a tool's directive.
 *
 * @param line - the line's text, after its `// ` or ` * `.
 * @returns whether it opens with one of those.
 */
function opensAsMore(line: string): boolean {
  return (
    line.startsWith("@") ||
    MARKDOWN_BLOCK.test(line) ||
    isLineDirective(` ${line}`)
  );
}

/**
 * Wraps a one-line doc comment's text into a starred block.
 *
 * @returns the block's lines, or `undefined` when it's left alone.
 */
function wrapDoc({
  room,
  text,
}: {
  /** The columns each line has after the indent and its ` * `. */
  room: number;

  /** The comment's whole text. */
  text: string;
}): string[] | undefined {
  if (!text.startsWith(DOC_OPENING) || !text.endsWith(DOC_CLOSING)) {
    return undefined;
  }

  const body = text.slice(DOC_OPENING.length, -DOC_CLOSING.length).trimEnd();
  const blanked = blankCodeSpans(body);

  if (blanked === undefined) {
    return undefined;
  }

  const tagStart = blanked.indexOf(EXAMPLE_TAG);
  const example = tagStart === -1 ? "" : body.slice(tagStart + 1);
  const prose = tagStart === -1 ? body : body.slice(0, tagStart).trimEnd();
  const tagCount = blanked.split("@").length - 1;

  if (
    prose === "" ||
    tagCount > (example === "" ? 0 : 1) ||
    widthOf(example) > room
  ) {
    return undefined;
  }

  const lines = wrapProse({ room, text: prose });

  return (
    lines && [
      "/**",
      ...lines.map((line) => ` * ${line}`),
      ...(example === "" ? [] : [" *", ` * ${example}`]),
      " */",
    ]
  );
}

/**
 * Wraps a `//` comment's text onto a second `//` line.
 *
 * @returns the two lines, or `undefined` when it's left alone.
 */
function wrapLine({
  room,
  text,
}: {
  /** The columns each line has after the indent and its `// `. */
  room: number;

  /** The comment's whole text. */
  text: string;
}): string[] | undefined {
  const body = text.slice(LINE_OPENING.length).trimEnd();

  if (
    !text.startsWith(LINE_OPENING) ||
    CODE_ENDING.test(body) ||
    blankCodeSpans(body) === undefined
  ) {
    return undefined;
  }

  const lines = wrapProse({ room, text: body });

  return lines?.length === 2
    ? lines.map((line) => `${LINE_OPENING}${line}`)
    : undefined;
}

/**
 * Fills lines with a text's words, breaking only at plain spaces and keeping
 * the spacing inside each line.
 *
 * @returns the lines, or `undefined` when the text doesn't start right after
 *   its opening or holds a `ONE_LINE_DIRECTIVE`, or a line would open as more
 *   than prose or end in a backslash, Markdown's hard break.
 */
function wrapProse({
  room,
  text,
}: {
  /** The columns each line has. */
  room: number;

  /** The text, whose only whitespace is plain spaces. */
  text: string;
}): string[] | undefined {
  const lines: string[] = [];
  let current = "";
  let end = 0;

  for (const { 0: word, index } of wordsOf(text)) {
    const longer = `${current}${text.slice(end, index)}${word}`;

    if (current === "" || widthOf(longer) <= room) {
      current = longer;
    } else {
      lines.push(current);
      current = word;
    }

    end = index + word.length;
  }

  lines.push(current);

  return text.startsWith(" ") ||
    ONE_LINE_DIRECTIVE.test(text) ||
    lines.some(opensAsMore) ||
    lines.slice(0, -1).some((line) => line.endsWith("\\"))
    ? undefined
    : lines;
}
