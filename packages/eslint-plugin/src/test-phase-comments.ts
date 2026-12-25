import type { AST, Rule, SourceCode } from "eslint";

import { type KitRule, ruleDocsUrl } from "./kit-rule.ts";
import { opensValue } from "./lines-around-comment.ts";
import { findTestFunction } from "./test-call.ts";

/**
 * A comment as ESLint hands it back, named through `SourceCode` so the plugin
 * needs no `@types/estree` of its own.
 */
type Comment = ReturnType<SourceCode["getAllComments"]>[number];

/** The names a phase goes by. */
const PHASE = "(?:Given|When|Then|And|Setup|Cleanup)";

/**
 * What tells a phase from prose that opens with the same word, such as
 * `// When the cache is cold`: the line's end, a colon or a dash.
 *
 * - A hyphen needs a space before it and no digit after, so `Setup-only` and
 *   `Then -1 is returned` stay prose.
 *
 * - The line may end inside a block, whose text goes on below.
 */
const PHASE_END = String.raw`(?=\s*(?:$|[\r\n:–—])|\s+-(?!\d))`;

/**
 * How a phase's line opens, well-formed or not, in a comment's text: one or
 * more phases joined by slashes, then the line's end, a colon or a dash.
 *
 * - It's for `jj-kit/long-comment-block`'s `partitionPattern` too, so `--fix`
 *   never folds a stack of phases, a bare `// Given` included, into one block
 *   before `jj-kit/test-phase-comments` reports them.
 *
 * @example `[{ partitionPattern: PHASE_PATTERN }]`
 */
export const PHASE_PATTERN: string =
  String.raw`^\s*${PHASE}(?:\s*\/\s*${PHASE})*` + PHASE_END;

/** A comment's text that opens as a phase, by {@link PHASE_PATTERN}. */
const PHASE_COMMENT = new RegExp(PHASE_PATTERN, "u");

/** A phase written in full: its name, a hyphen and a description. */
const WELL_FORMED = new RegExp(
  String.raw`^\s*${PHASE}(?:\/${PHASE})* - \S`,
  "u"
);

/**
 * A phase, or a join of them, that holds one a test can't do without, on the
 * comment's first line.
 */
const MAIN_PHASE = /^[\t /A-Za-z]*\b(?:Given|When|Then)\b/u;

/** What opens a starred block's text, before its first word. */
const BLOCK_OPENING = /^[\s*]+/u;

/**
 * Tells whether a comment opens its line and another comment ends on the line
 * above, where `jj-kit/lines-around-comment` asks for no blank line.
 *
 * - The one above may follow code or sit inside it, since that rule skips
 *   either.
 *
 * - One that comes first in its block or list doesn't count, whatever the line
 *   above holds, since Prettier deletes a blank line there.
 *
 * @returns whether it does.
 */
function isUnderComment({
  comment,
  sourceCode,
}: {
  /** The comment. */
  comment: Comment;

  /** The file's source. */
  sourceCode: SourceCode;
}): boolean {
  const { line } = (comment.loc as AST.SourceLocation).start;
  const token = comment as unknown as AST.Token;
  const before = sourceCode.getTokenBefore(token, { includeComments: true });

  // No other comment comes between it and the code before it.
  const isFirstComment = before === sourceCode.getTokenBefore(token);

  return (
    before?.loc?.end.line !== line &&
    sourceCode.getAllComments().some(({ loc }) => loc?.end.line === line - 1) &&
    !(isFirstComment && opensValue({ comment: token, sourceCode }))
  );
}

/**
 * Reads a comment's text from its first word, past a block's stars.
 *
 * @param comment - the comment.
 * @returns the text.
 */
function readText(comment: Comment): string {
  return comment.type === "Block"
    ? comment.value.replace(BLOCK_OPENING, "")
    : comment.value;
}

/**
 * Asks every test for comments that mark its phases, such as
 * `// Given - a failed entry`, `// When - requeueing it` and
 * `// Then - it's pending`.
 *
 * - A test needs one `Given`, `When` or `Then`, alone or joined, as
 *   `// Given/When - …`; `And`, `Setup` and `Cleanup` are phases too, but
 *   aren't enough alone.
 *
 * - It reports a blank line missing above a phase only under another comment,
 *   since `jj-kit/lines-around-comment` reports the rest.
 */
export const TEST_PHASE_COMMENTS: KitRule = {
  /**
   * Checks the comments inside each test's function.
   *
   * @param context - the rule's context, from ESLint.
   * @returns the rule's listeners.
   */
  create(context: Rule.RuleContext): Rule.RuleListener {
    const { sourceCode } = context;

    /** The comments already checked, for a test written inside another. */
    const checked = new Set<Comment>();

    return {
      /**
       * Reports a test with no phase, and each phase comment that's
       * malformed or stacked.
       *
       * @param call - the call, a test or not.
       */
      CallExpression(call): void {
        const testFunction = findTestFunction({ call, sourceCode });

        if (testFunction === undefined) {
          return;
        }

        const phases = sourceCode
          .getCommentsInside(testFunction)
          .filter((comment) => PHASE_COMMENT.test(readText(comment)));

        if (!phases.some((comment) => MAIN_PHASE.test(readText(comment)))) {
          context.report({ messageId: "missing", node: call.callee });
        }

        for (const comment of phases.filter((phase) => !checked.has(phase))) {
          checked.add(comment);

          const loc = comment.loc as AST.SourceLocation;

          if (!WELL_FORMED.test(readText(comment))) {
            context.report({ loc, messageId: "malformed" });
          }

          if (isUnderComment({ comment, sourceCode })) {
            const [start] = comment.range as AST.Range;
            const lineStart = start - loc.start.column;

            const lineBreak = sourceCode.text
              .slice(0, lineStart)
              .endsWith("\r\n")
              ? "\r\n"
              : "\n";

            context.report({
              fix: (fixer) =>
                fixer.insertTextBeforeRange([lineStart, start], lineBreak),
              loc,
              messageId: "stacked",
            });
          }
        }
      },
    };
  },
  meta: {
    docs: {
      description:
        "Require comments that mark a test's phases, such as `// Given - a failed entry`.",
      recommended: false,
      url: ruleDocsUrl("test-phase-comments"),
    },
    fixable: "whitespace",

    // It reads JavaScript's comments and calls, so ESLint refuses it, naming
    // the rule, on a file another language plugin parses.
    languages: ["js/js"],
    messages: {
      malformed:
        "Write a phase as its name, a hyphen and what it holds, such as `// Given - a failed entry`, joining two with a bare slash, as `// Given/When - …`.",
      missing:
        "Mark this test's phases with comments, such as `// Given - a failed entry`, `// When - requeueing it` and `// Then - it's pending`; one Given, When or Then is enough.",
      stacked:
        "Expected a blank line above this phase; two phases with no code between them can also be one, as `// Given/When - …`.",
    },
    schema: [],
    type: "suggestion",
  },
};
