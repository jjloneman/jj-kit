import { ConventionsError } from "./errors.ts";

/** One of the kit's comments, such as a marker of the block. */
export type KitComment = {
  /**
   * The text between `<!--` and `-->`, each run of whitespace and line breaks
   * as one space, so a wrapped comment reads as an unwrapped one.
   */
  body: string;

  /** The offset right after its `-->`. */
  end: number;

  /** The offset of its `<!--`. */
  start: number;
};

/** The word every comment of the kit's opens with. */
export const PREFIX = "jj-kit-conventions";

/** What opens an HTML comment. */
const COMMENT_OPEN = "<!--";

/** What closes an HTML comment. */
export const COMMENT_CLOSE = "-->";

/** What opens each of the kit's comments, and no longer word. */
const KIT_OPEN = new RegExp(
  String.raw`${COMMENT_OPEN}\s*${PREFIX}(?![\w-])`,
  "gu"
);

/** Each run of whitespace, line breaks included. */
const WHITESPACE = /\s+/gu;

/**
 * Finds the kit's comments in a file.
 *
 * - One counts wherever it starts its line, after any indent, one of the kit's
 *   or a comment that's whole on that line, a code fence included. Telling
 *   what's code apart takes a whole Markdown parser, and a near miss would hide
 *   a marker or an `off` comment with nothing said.
 *
 * - One that fills a code span, judged by the backticks on its line alone, is
 *   only shown, so a doc can name one.
 *
 * - One after anything else on its line is an error.
 *
 * @param text - The file's text.
 * @returns The comments, in order.
 * @throws {@link ConventionsError} When a comment isn't closed, or follows
 *   other text on its line.
 */
export function findKitComments(text: string): KitComment[] {
  const comments: KitComment[] = [];

  for (const { index: start } of text.matchAll(KIT_OPEN)) {
    const close = text.indexOf(COMMENT_CLOSE, start);
    const inside = text.slice(start + COMMENT_OPEN.length, close);
    const line = text.slice(0, start).split("\n").length;

    // One left open runs on into the next comment, whose end it would take.
    if (close === -1 || inside.includes(COMMENT_OPEN)) {
      throw new ConventionsError(
        `has a ${COMMENT_OPEN} ${PREFIX} comment on line ${line} that's ` +
          `never closed`
      );
    }

    const body = inside.replace(WHITESPACE, " ").trim();
    const end = close + COMMENT_CLOSE.length;

    // The comment before may have wrapped onto this line.
    const from = Math.max(
      text.lastIndexOf("\n", start) + 1,
      comments.at(-1)?.end ?? 0
    );

    const before = text.slice(from, start);

    if (fillsCodeSpan({ after: text.slice(end), before })) {
      continue;
    }

    if (!hasOnlyComments(before)) {
      throw new ConventionsError(
        `has <!-- ${body} --> after other text on line ${line}; move it to ` +
          `a line of its own`
      );
    }

    comments.push({ body, end, start });
  }

  return comments;
}

/**
 * Says whether a comment is all that a code span holds.
 *
 * @returns Whether a backtick right before it opens a span, and one right after
 *   it closes the span.
 */
function fillsCodeSpan({
  after,
  before,
}: {
  /** What comes after the comment. */
  after: string;

  /** What comes before the comment on its line. */
  before: string;
}): boolean {
  const backticks = before.split("`").length - 1;

  return before.endsWith("`") && after.startsWith("`") && backticks % 2 === 1;
}

/**
 * Says whether a stretch of a line holds nothing but whole comments.
 *
 * @param text - The stretch.
 * @returns Whether only whitespace is left beside them.
 */
function hasOnlyComments(text: string): boolean {
  let rest = text.trimStart();

  while (rest.startsWith(COMMENT_OPEN)) {
    const close = rest.indexOf(COMMENT_CLOSE, COMMENT_OPEN.length);

    if (close === -1) {
      return false;
    }

    rest = rest.slice(close + COMMENT_CLOSE.length).trimStart();
  }

  return rest === "";
}
