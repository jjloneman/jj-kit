import type { SourceCode } from "eslint";

import { type KitRule, ruleDocsUrl } from "./kit-rule.ts";
import { isLineDirective } from "./long-comment-block.ts";

/** A block comment's opening, `/*` and any more stars, such as `/**`'s. */
const BLOCK_OPENING = /^\/\*+/u;

/** A block comment's later line: its indent, a `*` if any, and the spaces. */
const CONTINUATION = /^\s*\*?\s*/u;

/**
 * The options a repo leaves out, which ESLint merges into its own: `max` is
 * the kit's 80-column limit, Prettier's `printWidth`.
 */
const DEFAULT_OPTIONS: Options = { max: 80 };

/** A line's first character past its indent. */
const NOT_SPACE = /\S/u;

/** A comment's opening marker, `//`, `/*` or `/**`, and the spaces after it. */
const OPENER = /^(?:\/\/|\/\*+)\s*/u;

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

/** One line's part of a comment, from where it starts there to its end. */
type CommentLine = {
  /** The UTF-16 index the part ends at, as ESLint's `loc` counts. */
  end: number;

  /** Whether it's the comment's first line, which holds its `//` or `/*`. */
  isFirst: boolean;

  /** The line's whole text. */
  line: string;

  /** The line's number, from 1. */
  number: number;

  /** The UTF-16 index the part starts at. */
  start: number;
};

/** The rule's options. */
type Options = {
  /** The last column a comment may end at, `80` by default. */
  max: number;
};

/**
 * `SourceCode` with `getInlineConfigNodes`, which ESLint's JavaScript source
 * code has and `@eslint/core`'s language interface names, but `eslint`'s own
 * types leave out, as of ESLint 10.15.
 */
type WithInlineConfig = {
  /** Lists the comments ESLint reads as inline config, its directives. */
  getInlineConfigNodes: () => readonly unknown[];
} & SourceCode;

/**
 * Finds the UTF-16 index where a line reaches a column, as ESLint's `loc`
 * counts.
 *
 * @returns the index right after the line's first `column` code points.
 */
function indexAtColumn({
  column,
  line,
}: {
  /** The column, counted in code points. */
  column: number;

  /** The line's text. */
  line: string;
}): number {
  return Array.from(line).slice(0, column).join("").length;
}

/**
 * Whether no wrap can bring a comment's line within the limit: the word that
 * runs past it, placed where the line's text starts, would still end past it.
 *
 * - The line's text starts after its `//`, a block's later line's `*`, or a
 *   block's opening, counted as wide as the ` * ` it would wrap onto, so
 *   `/** ` counts one column less.
 *
 * - A trailing comment's text starts where it would start moved above its
 *   code, after the code line's indent.
 *
 * - A line whose overflow starts in a space, or in code before the comment,
 *   can wrap there, or move.
 *
 * @returns whether the line can't be wrapped to fit.
 */
function isUnwrappable({
  max,
  part,
}: {
  /** The last column a comment may end at. */
  max: number;

  /** The comment's part of the line. */
  part: CommentLine;
}): boolean {
  const { end, isFirst, line, start } = part;
  const before = line.slice(0, start);
  const text = line.slice(start, end);
  const rest = text.replace(isFirst ? OPENER : CONTINUATION, "");
  const opening = widthOf(text) - widthOf(text.replace(BLOCK_OPENING, ""));
  const extraStars = Math.max(0, opening - "/*".length);
  const indent =
    before.trim() === "" ? before : line.slice(0, line.search(NOT_SPACE));
  const restStart = widthOf(line.slice(0, end)) - widthOf(rest);
  const textStart =
    widthOf(indent) + widthOf(text) - widthOf(rest) - extraStars;
  const overflow = Array.from(rest.matchAll(WORD)).find((match) => {
    const wordStart = restStart + widthOf(rest.slice(0, match.index));

    return wordStart <= max && wordStart + widthOf(match[0]) > max;
  });

  return overflow !== undefined && textStart + widthOf(overflow[0]) > max;
}

/**
 * Lists a comment's parts, one per line it covers, as ESLint numbers lines.
 *
 * @returns each line's part of the comment.
 */
function partsOf({
  comment,
  sourceCode,
}: {
  /** The comment. */
  comment: Comment;

  /**
   * The file, whose `lines` split where ESLint counts a line break: CRLF, CR,
   * LF, U+2028 and U+2029.
   */
  sourceCode: SourceCode;
}): CommentLine[] {
  const { end, start } = sourceCode.getLoc(comment);

  return sourceCode.lines
    .slice(start.line - 1, end.line)
    .map((line, offset) => {
      const number = start.line + offset;

      return {
        end: number === end.line ? end.column : line.length,
        isFirst: offset === 0,
        line,
        number,
        start: offset === 0 ? start.column : 0,
      };
    });
}

/**
 * Counts a text's columns as the kit's other rules do: one per code point,
 * with a tab as one.
 *
 * @param text - the text to measure.
 * @returns its width in columns.
 */
function widthOf(text: string): number {
  return Array.from(text).length;
}

/**
 * Reports a comment that runs past the column limit, line by line, since
 * Prettier wraps code but never a comment.
 *
 * - A line no wrap can bring within the limit is left alone: one whose word
 *   running past it, such as a long URL or code span, can't fit where its
 *   text starts either.
 *
 * - A directive is left alone too: a comment ESLint reads as inline config,
 *   a `//` comment `long-comment-block` reads as another tool's directive,
 *   and a shebang.
 */
export const MAX_COMMENT_LENGTH: KitRule = {
  /**
   * Checks every comment once the file is read.
   *
   * @param context - the rule's context.
   * @returns the visitor.
   */
  create(context) {
    // ESLint merges `meta.defaultOptions` into the options a repo sets.
    const [{ max }] = context.options as [Options];
    const { sourceCode } = context;

    return {
      Program() {
        const directives = new Set<unknown>(
          (sourceCode as WithInlineConfig).getInlineConfigNodes()
        );

        for (const comment of sourceCode.getAllComments()) {
          if (
            directives.has(comment) ||
            (comment.type as string) === "Shebang" ||
            (comment.type === "Line" && isLineDirective(comment.value))
          ) {
            continue;
          }

          for (const part of partsOf({ comment, sourceCode })) {
            const column = widthOf(part.line.slice(0, part.end));

            if (column <= max || isUnwrappable({ max, part })) {
              continue;
            }

            const limit = indexAtColumn({ column: max, line: part.line });

            context.report({
              data: { column: String(column), max: String(max) },
              loc: {
                end: { column: part.end, line: part.number },
                start: {
                  column: Math.max(part.start, limit),
                  line: part.number,
                },
              },
              messageId: "tooLong",
            });
          }
        }
      },
    };
  },
  meta: {
    defaultOptions: [DEFAULT_OPTIONS],
    docs: {
      description:
        "require a comment to end within the column limit, unless no wrap " +
        "can bring it there",
      recommended: true,
      url: ruleDocsUrl("max-comment-length"),
    },

    // The rule reads JavaScript comments, so ESLint refuses it on other
    // languages rather than crashing inside it.
    languages: ["js/js"],
    messages: {
      tooLong:
        "This comment runs to column {{column}}, past {{max}}, and " +
        "Prettier never wraps a comment: wrap it, or move a trailing one " +
        "above its line.",
    },
    schema: [
      {
        additionalProperties: false,
        properties: { max: { minimum: 1, type: "integer" } },
        type: "object",
      },
    ],
    type: "layout",
  },
};
