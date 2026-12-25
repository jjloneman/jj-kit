import type { Rule, SourceCode } from "eslint";

import { type KitRule, ruleDocsUrl } from "./kit-rule.ts";
import { isLineDirective } from "./long-comment-block.ts";
import { widthOf, wordsOf, wrapComment } from "./wrap-comment.ts";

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

/**
 * A comment's opening marker, `//`, `/*`, `/**`, or YAML's `#` and any more,
 * such as `##`'s, and the spaces after it.
 */
const OPENER = /^(?:\/\/|\/\*+|#+)\s*/u;

/**
 * The code a pin's tag trails, which `pinned-uses`, Renovate and pre-commit
 * read on the same line: a value ending in a full 40-character commit SHA or
 * a `sha256` digest, after an `@`, a space or a quote, and any closing quote,
 * such as `uses: <action>@<sha>` or pre-commit's `rev: <sha>`.
 */
const PINNED_VALUE = /(?:^|[\s"'@])(?:[\da-f]{40}|sha256:[\da-f]{64})["']?$/u;

/**
 * A YAML comment's text that makes it a tool's directive, which the tool reads
 * only in that one comment, own-line or trailing: a YAML language server's
 * schema, a Renovate regex manager's annotation, and Prettier's, yamllint's
 * and zizmor's suppressions.
 */
const YAML_DIRECTIVE = new RegExp(
  [
    String.raw`^\s*(?:yaml-language-server:|renovate:|zizmor:`,
    String.raw`|prettier-ignore(?:\s|$)|yamllint\s+(?:disable|enable))`,
  ].join(""),
  "u"
);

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
 * code, eslint-plugin-yml's and eslint-plugin-jsonc's have and `@eslint/core`'s
 * language interface names, but `eslint`'s own types leave out, as of ESLint
 * 10.15.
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
 * Whether a comment is left alone whole, since no wrap may split it or move
 * it: a directive, or a pin's tag.
 *
 * - A `#` comment is YAML's, whose directives are its own, and whose trailing
 *   comment after a pinned value is the pin's tag.
 *
 * @returns whether the rule skips the comment.
 */
function isExempt({
  comment,
  directives,
  sourceCode,
}: {
  /** The comment. */
  comment: Comment;

  /** The comments ESLint reads as inline config. */
  directives: ReadonlySet<unknown>;

  /** The file the comment sits in. */
  sourceCode: SourceCode;
}): boolean {
  if (directives.has(comment) || (comment.type as string) === "Shebang") {
    return true;
  }

  const [start] = sourceCode.getRange(comment);

  if (sourceCode.text[start] !== "#") {
    return comment.type === "Line" && isLineDirective(comment.value);
  }

  const { column } = sourceCode.getLoc(comment).start;
  const before = sourceCode.text.slice(start - column, start).trimEnd();

  return YAML_DIRECTIVE.test(comment.value) || PINNED_VALUE.test(before);
}

/**
 * Whether no wrap can bring a comment's line within the limit: the word that
 * runs past it, placed where the line's text starts, would still end past it.
 *
 * - The line's text starts after its `//` or `#`, a block's later line's
 *   `*`, or a block's opening, counted as wide as the ` * ` it would wrap
 *   onto, so `/** ` counts one column less.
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

  const overflow = wordsOf(rest).find((match) => {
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
   * The file, whose `lines` split where its language counts a line break:
   * where its comments' `loc` does, except JSONC's, whose `loc` also counts a
   * lone CR, U+2028 and U+2029, so a comment after one can be missed.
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
 * Reports a comment that runs past the column limit, line by line, since
 * Prettier wraps code but never a comment.
 *
 * - A line no wrap can bring within the limit is left alone: one whose word
 *   running past it, such as a long URL or code span, can't fit where its
 *   text starts either.
 *
 * - A directive is left alone too: a comment ESLint reads as inline config,
 *   a `//` comment `long-comment-block` reads as another tool's directive, a
 *   YAML tool's `#` directive, and a shebang; so is a pin's trailing tag.
 *
 * - It fixes only a one-line JavaScript comment `wrapComment` can wrap
 *   without judgment, and reports every other one without a fix.
 *
 * - It reads JavaScript's comments, and YAML's and JSONC's through
 *   eslint-plugin-yml's and eslint-plugin-jsonc's languages, whose comments
 *   ESLint hands back in the same shape.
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
          if (isExempt({ comment, directives, sourceCode })) {
            continue;
          }

          for (const part of partsOf({ comment, sourceCode })) {
            const column = widthOf(part.line.slice(0, part.end));

            if (column <= max || isUnwrappable({ max, part })) {
              continue;
            }

            const limit = indexAtColumn({ column: max, line: part.line });
            const wrapped = wrapComment({ comment, max, sourceCode });

            context.report({
              data: { column: String(column), max: String(max) },
              fix:
                wrapped === undefined
                  ? null
                  : (fixer): Rule.Fix =>
                      fixer.replaceTextRange(
                        sourceCode.getRange(comment),
                        wrapped
                      ),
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
    fixable: "code",

    // The rule reads JavaScript's, JSONC's and YAML's comments, so ESLint
    // refuses it on other languages rather than crashing inside it.
    languages: ["js/js", "jsonc/x", "yml/yaml"],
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
