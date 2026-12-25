import type { Rule, SourceCode } from "eslint";

import { type KitRule, ruleDocsUrl } from "./kit-rule.ts";

/** A block comment's first line, when it holds nothing but whitespace. */
const BLANK_FIRST_LINE = /^[^\S\n\r\u2028\u2029]*(?:\r\n|[\n\r\u2028\u2029])/u;

/** A block comment's last line, when it holds nothing but whitespace. */
const BLANK_LAST_LINE = /(?:\r\n|[\n\r\u2028\u2029])[^\S\n\r\u2028\u2029]*$/u;

/**
 * The end of a directive's name: no word character or hyphen after it, so
 * `prettier-ignore` doesn't match `prettier-ignored` or `prettier-ignore-me`.
 */
const WORD_END = String.raw`(?![\w-])`;

/** Node's test runner's `node:coverage` comments, in either kind of comment. */
const NODE_COVERAGE = String.raw`node:coverage\s`;

/** Prettier's `prettier-ignore`, in either kind of comment. */
const PRETTIER_IGNORE = `prettier-ignore${WORD_END}`;

/**
 * TypeScript's `@ts-expect-error` and `@ts-ignore`, with no boundary after the
 * name, since TypeScript's own pattern has none: it still reads
 * `// @ts-ignore-next` as a suppression.
 */
const TS_SUPPRESSION = "@ts-(?:expect-error|ignore)";

/** TypeScript's `@ts-` directives, as a block comment opens with one. */
const TS_DIRECTIVE =
  String.raw`@ts-(?:expect-error|ignore|nocheck|check)` + WORD_END;

/** A `disable` keyword, alone or for one line. */
const DISABLE_KEYWORD = "disable(?:-line|-next-line)?";

/**
 * The rest of an ESLint or oxlint `enable` or `disable` comment's keyword,
 * after the tool's name, ending at whitespace or the comment's end.
 */
const TOGGLE_KEYWORD = String.raw`-(?:enable|${DISABLE_KEYWORD})(?:\s|$)`;

/** Editors' `#region` and `#endregion` folding markers. */
const REGION = `#(?:end)?region${WORD_END}`;

/** Biome's, Deno's and TSLint's suppressions, each read by its opening. */
const OTHER_SUPPRESSIONS = ["biome-ignore", "deno-lint-ignore", "tslint:"];

/**
 * Whitespace as Deno's Rust regexes read it, whose Unicode `\s` takes U+0085,
 * which JavaScript's lacks.
 */
const DENO_SPACE = String.raw`[\s\u0085]*`;

/**
 * Deno's type pragmas, `@ts-types`, `@ts-self-types` and the legacy
 * `@deno-types`, by their opening through `=`, in either kind of comment.
 *
 * - Deno reads one only at the comment's start, in any case, so a starred
 *   block's `* @ts-types=` line hides it.
 *
 * - The `i` flag folds as Deno's `(?i)` does, Unicode's simple case folding,
 *   so `@tſ-types=` counts, which is why it's a pattern of its own.
 */
const DENO_TYPES_PRAGMA = new RegExp(
  String.raw`^${DENO_SPACE}@(?:deno-types|ts-(?:self-)?types)${DENO_SPACE}=`,
  "iu"
);

/**
 * JSX pragmas, `@jsx`, `@jsxFrag`, `@jsxImportSource`, `@jsxRuntime` and Deno's
 * `@jsxImportSourceTypes`, by their whole name, anywhere in a comment.
 *
 * - TypeScript, Deno and swc read one only in a block, so a fold turns a `//`
 *   one on, and starring a block can change the value they read.
 *
 * - TypeScript reads one anywhere in a block's line, and each tool takes a
 *   bare name's value from the next text, so the name ends at whitespace as
 *   Deno reads it, which takes U+0085, or at the line's end.
 *
 * - The `i` flag folds as Deno's `(?i)` does, and covers TypeScript's
 *   lowercasing and swc's exact case; it also takes `@jſx`, which no tool
 *   reads, which only ends a run.
 */
const JSX_PRAGMA = new RegExp(
  String.raw`@jsx(?:Frag|ImportSource(?:Types)?|Runtime)?(?=[\s\u0085]|$)`,
  "iu"
);

/**
 * A block comment's opening text that makes it a tool's directive rather than
 * prose, so its shape is the tool's to decide: based on stylistic's list, as of
 * 6.0.1, with the other linters' suppressions and `#region` that a `//` line's
 * list has; Deno's type pragmas, matched apart by `DENO_TYPES_PRAGMA`, count
 * too, and so does a block holding a JSX pragma anywhere, by `JSX_PRAGMA`.
 *
 * - A block can afford the broad list, since a prose block rarely opens with
 *   `global` or `exported` and a directive block always does.
 */
const BLOCK_DIRECTIVE = opensWithAny([
  String.raw`eslint(?:-enable|-disable(?:-line|-next-line)?|-env)?(?:\s|$)`,
  `oxlint${TOGGLE_KEYWORD}`,
  String.raw`globals?\s`,
  String.raw`exported\s`,
  TS_DIRECTIVE,
  PRETTIER_IGNORE,
  String.raw`[vc]8\s+ignore${WORD_END}`,
  String.raw`istanbul\s`,
  NODE_COVERAGE,
  String.raw`jshint\s`,
  String.raw`jslint\s`,
  String.raw`webpack[A-Z]\w*\s*:`,
  REGION,
  ...OTHER_SUPPRESSIONS,
]);

/** The options a repo leaves out, which ESLint merges into its own. */
const DEFAULT_OPTIONS: Options = { minLines: 3 };

/**
 * Every line break ESLint counts when it numbers lines, so a block's lines
 * split where an editor shows them.
 */
const LINE_BREAK = /\r\n|[\n\r\u2028\u2029]/u;

/** The `ts-` of a TypeScript pragma's name, in any case. */
const TS_PRAGMA_PREFIX = String.raw`[Tt][Ss]-`;

/**
 * The rest of the name of TypeScript's `@ts-nocheck` or `@ts-check`, in any
 * case, as TypeScript lowercases it before reading it.
 *
 * - Each letter is spelled out rather than matched with the `i` flag, whose
 *   Unicode folding takes `ſ` for `s`, which `toLowerCase` keeps; the Kelvin
 *   sign, which `toLowerCase` turns into `k`, is the one other letter.
 */
const TS_PRAGMA_NAME = String.raw`(?:[Nn][Oo])?[Cc][Hh][Ee][Cc][Kk\u212A]`;

/**
 * TypeScript's `@ts-nocheck` and `@ts-check` in a `//` comment, by their whole
 * name, which ends at whitespace, a colon or the line's end, as TypeScript
 * reads one: it reads `// @TS-NOCHECK`, but not `// @ts-nocheck-foo` or
 * `// @ts-nocheck.`; `header-comment-spacing` reads it too.
 */
export const TS_PRAGMA: string = String.raw`@${TS_PRAGMA_PREFIX}${TS_PRAGMA_NAME}(?=[\s:]|$)`;

/**
 * A `//` comment's text that makes it a tool's directive, which must stay a
 * line comment of its own: narrower than stylistic's list, whose `global`,
 * `exported` and bare `eslint` patterns match prose such as `// global state`.
 *
 * - Other linters' suppressions count too, Biome's, oxlint's, Deno's and
 *   TSLint's, since each reads only a comment that opens with it, and so do
 *   Deno's type pragmas and JSX pragmas, matched apart by `DENO_TYPES_PRAGMA`
 *   and `JSX_PRAGMA`.
 *
 * - `#region` and `#endregion` are editors' folding markers, which a block
 *   would hide.
 *
 * - ESLint's and oxlint's are matched by their full keywords, so prose that
 *   names a package, such as `// eslint-plugin-yml reads…`, isn't one.
 */
const LINE_DIRECTIVE = opensWithAny([
  `(?:eslint|oxlint)${TOGGLE_KEYWORD}`,
  TS_PRAGMA,
  PRETTIER_IGNORE,
  String.raw`(?:[vc]8|istanbul)\s+ignore${WORD_END}`,
  NODE_COVERAGE,
  REGION,
  ...OTHER_SUPPRESSIONS,
]);

/**
 * A multi-line block comment's last line, after the last line break
 * TypeScript counts, which are the ones ESLint counts too.
 */
const LAST_LINE = /[\n\r\u2028\u2029](?<line>[^\n\r\u2028\u2029]*)$/u;

/** Any character but a line break. */
const NOT_LINE_BREAK = /[^\n\r\u2028\u2029]/gu;

/**
 * A `//# sourceMappingURL=` or `//# sourceURL=` comment, or its legacy `//@`
 * form, read only in that form, with nothing before its `#` or `@`.
 */
const SOURCE_URL = /^[#@]\s*source(?:Mapping)?URL=/u;

/** A line of a starred block, which opens with `*` after its indent. */
const STARRED_LINE = /^\s*\*/u;

/**
 * A suppression that TypeScript applies to the next line of code, looking back
 * past blank lines and `//` lines, but not past a block comment's: in a block
 * comment's text, as TypeScript reads it, with any `/` and `*` after `/*` on a
 * one-line block, or after a multi-line block's last line's indent.
 */
const TS_BLOCK_SUPPRESSION = new RegExp(
  String.raw`^[*/]*\s*${TS_SUPPRESSION}`,
  "u"
);

/**
 * The same suppression in a `//` or `///` comment, which TypeScript reads only
 * right after the slashes and any whitespace, so not in `//* @ts-ignore`.
 */
const TS_LINE_SUPPRESSION = new RegExp(
  String.raw`^\/?\s*${TS_SUPPRESSION}`,
  "u"
);

/**
 * A comment as ESLint hands it back, named through `SourceCode` so the plugin
 * needs no `@types/estree` of its own.
 */
type Comment = ReturnType<SourceCode["getAllComments"]>[number];

/** The rule's options. */
type Options = {
  /** The fewest stacked `//` lines reported, three by default. */
  minLines: number;

  /**
   * A pattern, compiled with the `u` flag, whose matching line starts a
   * new comment, such as `test-phase-comments`' `PHASE_PATTERN`.
   */
  partitionPattern?: string;
};

/** A run of stacked `//` comments, one per line, at one column. */
type Run = {
  /** The run's comments, top to bottom. */
  comments: Comment[];

  /**
   * The run's first comment, kept apart from `comments` since indexing an
   * array is typed as possibly `undefined`.
   */
  first: Comment;

  /**
   * Whether a `@ts-expect-error` or `@ts-ignore` above the run still reaches
   * the code under it, with only blank lines and lines that open with `//`
   * between.
   */
  isUnderTsDirective: boolean;

  /** The run's last comment, kept apart for the same reason as `first`. */
  last: Comment;

  /** The line break between its lines, empty while it has one line. */
  lineBreak: string;
};

/**
 * Whether a comment's text holds a JSX pragma, by `JSX_PRAGMA`, which
 * `header-comment-spacing` reads too, to tell a file's pragma block from a
 * declaration's doc comment.
 *
 * @param value - the comment's text.
 * @returns whether it holds one.
 */
export function hasJsxPragma(value: string): boolean {
  return JSX_PRAGMA.test(value);
}

/**
 * Whether a `//` comment is a tool's directive, which must stay one line
 * comment of its own: by `LINE_DIRECTIVE`, a Deno type pragma, a JSX pragma,
 * a `//# sourceMappingURL=` line, or a triple-slash line, such as
 * `/// <reference … />`.
 *
 * - `max-comment-length` reads it too, so the two rules agree on what a
 *   directive is.
 *
 * @param value - the comment's text after its `//`.
 * @returns whether the comment is a directive.
 */
export function isLineDirective(value: string): boolean {
  return (
    LINE_DIRECTIVE.test(value) ||
    DENO_TYPES_PRAGMA.test(value) ||
    JSX_PRAGMA.test(value) ||
    SOURCE_URL.test(value) ||
    value.startsWith("/")
  );
}

/**
 * Builds the starred block a run of `//` comments becomes, at the run's
 * indent and with the file's own line break.
 *
 * @returns the block's text, from `/*` to its closing delimiter.
 */
function buildBlock({
  run,
  sourceCode,
}: {
  /** The run, two lines or more. */
  run: Run;

  /** The file the run sits in. */
  sourceCode: SourceCode;
}): string {
  const [start] = sourceCode.getRange(run.first);

  const indent = sourceCode.text.slice(
    start - sourceCode.getLoc(run.first).start.column,
    start
  );

  const lines = run.comments.map(({ value }) => {
    const text = value.startsWith(" ") ? value.slice(1) : value;

    return text.trim() === "" ? `${indent} *` : `${indent} * ${text}`;
  });

  return ["/*", ...lines, `${indent} */`].join(run.lineBreak);
}

/**
 * Compiles `partitionPattern`, naming the option when it isn't a valid
 * pattern, since the schema can only check that it's a string.
 *
 * @param pattern - the option's value, if a repo set it.
 * @returns the compiled pattern, or `undefined` with none set.
 */
function compilePartition(pattern: string | undefined): RegExp | undefined {
  if (pattern === undefined) {
    return undefined;
  }

  try {
    return new RegExp(pattern, "u");
  } catch (error) {
    throw new Error(
      `jj-kit/long-comment-block: partitionPattern ${JSON.stringify(pattern)} isn't a valid pattern with the u flag.`,
      { cause: error }
    );
  }
}

/**
 * Tells whether a comment holds a `@ts-expect-error` or `@ts-ignore` that
 * TypeScript reads, where its scanner looks for one.
 *
 * - In a `//` or `///` comment, right after the slashes and any whitespace.
 *
 * - In a one-line block, from its start; in a multi-line block, only on its
 *   last line, after its indent, so a block that opens with one and goes on to
 *   prose holds none.
 *
 * @param comment - the comment to read.
 * @returns `true` when TypeScript reads a suppression from it.
 */
function holdsTsSuppression(comment: Comment): boolean {
  if (comment.type === "Line") {
    return TS_LINE_SUPPRESSION.test(comment.value);
  }

  const lastLine = LAST_LINE.exec(comment.value)?.groups?.line;

  return TS_BLOCK_SUPPRESSION.test(lastLine?.trimStart() ?? comment.value);
}

/**
 * Tells whether a comment opens its line, with only whitespace before it.
 *
 * @returns `true` when no token or comment ends on the comment's first line.
 */
function isOwnLine({
  comment,
  sourceCode,
}: {
  /** The comment to check. */
  comment: Comment;

  /** The file the comment sits in. */
  sourceCode: SourceCode;
}): boolean {
  const before = sourceCode.getTokenBefore(comment, { includeComments: true });

  return (
    before === null ||
    sourceCode.getLoc(before).end.line < sourceCode.getLoc(comment).start.line
  );
}

/**
 * Tells whether a multi-line block comment is starred: `/*` and its closing
 * delimiter on lines of their own, and every line between opening with `*`.
 *
 * @param comment - the block comment to check.
 * @returns `true` when the block has that shape.
 */
function isStarredBlock(comment: Comment): boolean {
  return (
    BLANK_FIRST_LINE.test(comment.value) &&
    BLANK_LAST_LINE.test(comment.value) &&
    comment.value
      .split(LINE_BREAK)
      .slice(1, -1)
      .every((line) => STARRED_LINE.test(line))
  );
}

/**
 * Tells whether a line stops TypeScript's walk back from an error's line to a
 * suppression above it, as its `markPrecedingCommentDirectiveLine` does: any
 * line but a blank one or one that opens with `//` once trimmed, read as text,
 * so a template literal's line that opens with `//` passes too.
 *
 * @param line - the line's text, without its line break.
 * @returns `true` when the walk stops at the line.
 */
function isTsWalkStop(line: string): boolean {
  const text = line.trim();

  return text !== "" && !text.startsWith("//");
}

/**
 * Builds a pattern for text that opens, after any whitespace, with one of
 * the given alternatives.
 *
 * @param alternatives - each alternative's pattern source.
 * @returns the pattern, compiled with the `u` flag.
 */
function opensWithAny(alternatives: readonly string[]): RegExp {
  return new RegExp(String.raw`^\s*(?:${alternatives.join("|")})`, "u");
}

/**
 * Reports a comment of `minLines` lines or more written as stacked `//`
 * lines, and fixes it to a starred block, so a long comment is one block.
 *
 * - A run is own-line `//` comments on lines in a row at one column; a
 *   directive, a `//# sourceMappingURL=` or `//# sourceURL=` line or its
 *   legacy `//@` form, a triple-slash line, a block comment, a gap or a line
 *   `partitionPattern` matches starts a new one, and a trailing comment
 *   after code is never part of one.
 *
 * - A `@ts-expect-error` or `@ts-ignore` that leaves a run unfixed is read as
 *   TypeScript reads it: however its name runs on, such as `@ts-ignore-next`,
 *   and in a multi-line block only from its last line. A `@ts-nocheck` or
 *   `@ts-check` ends a run in any case, and so does a Deno type pragma, such
 *   as `@ts-types=`, or a JSX pragma anywhere in the line, such as
 *   `@jsxImportSource`, which a block would turn on.
 *
 * - The fix keeps each line's column: ` * ` takes the place of `// `.
 *
 * - A run holding the block's closing delimiter, or one that a
 *   `@ts-expect-error` or `@ts-ignore` above it still reaches past blank
 *   lines and lines that open with `//`, is reported without a fix: the first
 *   would end the block early, and the second would put a block between the
 *   directive and its code, which TypeScript doesn't look past.
 *
 * - It also reports a multi-line block comment on its own line that isn't
 *   starred, unfixed, leaving out `/**` doc blocks and `/*!` license blocks,
 *   which TSDoc and Prettier shape, and directive blocks: one that opens
 *   with a tool's directive, holds a JSX pragma, or holds a TypeScript
 *   suppression on its last line.
 */
export const LONG_COMMENT_BLOCK: KitRule = {
  /**
   * Builds the rule's listeners for one linted file.
   *
   * @param context - the rule context for the file being linted.
   * @returns the listeners, keyed by the AST node they visit.
   */
  create(context) {
    const { sourceCode } = context;

    // ESLint merges `meta.defaultOptions` into the options a repo sets.
    const [{ minLines, partitionPattern }] = context.options as [Options];
    const partition = compilePartition(partitionPattern);

    /**
     * Reports a run of `minLines` or more lines, with a fix when one is safe.
     *
     * @param run - the run to report, of any length.
     */
    function reportRun(run: Run): void {
      if (run.comments.length < minLines) {
        return;
      }

      const isFixable =
        !run.isUnderTsDirective &&
        run.comments.every(({ value }) => !value.includes("*/"));

      context.report({
        data: { count: String(run.comments.length) },
        fix: isFixable
          ? (fixer): Rule.Fix =>
              fixer.replaceTextRange(
                [
                  sourceCode.getRange(run.first)[0],
                  sourceCode.getRange(run.last)[1],
                ],
                buildBlock({ run, sourceCode })
              )
          : null,
        loc: {
          end: sourceCode.getLoc(run.last).end,
          start: sourceCode.getLoc(run.first).start,
        },
        messageId: "stacked",
      });
    }

    return {
      /**
       * Groups the file's own-line comments into runs, in source order, and
       * reports each long run and each bare multi-line block.
       */
      Program() {
        let run: Run | undefined;

        /*
         * How far TypeScript's walk back to the latest suppression above
         * reaches, read one line at a time as runs open below it.
         *
         * - Only the latest counts: an earlier one is reached only through the
         *   latest one's line and the lines after it, so it reaches no run the
         *   latest doesn't.
         *
         * - `reachedLine` is the last line, counted from 1, the walk is known
         *   to pass, and `isReachStopped` says a line after it stops the walk,
         *   so each line is read once per suppression.
         */
        let isReachStopped = true;
        let reachedLine = 0;

        /** Reports the open run, if any, and closes it. */
        function closeRun(): void {
          if (run !== undefined) {
            reportRun(run);
          }

          run = undefined;
        }

        /**
         * Tells whether TypeScript's walk back from a line reaches the latest
         * suppression above it.
         *
         * @param line - the line to walk back from, counted from 1.
         * @returns `true` when no line between stops the walk.
         */
        function reachesTsDirective(line: number): boolean {
          if (!isReachStopped) {
            const stop = sourceCode.lines
              .slice(reachedLine, line - 1)
              .findIndex(isTsWalkStop);

            isReachStopped = stop !== -1;
            reachedLine = isReachStopped ? reachedLine + stop : line - 1;
          }

          return !isReachStopped;
        }

        for (const comment of sourceCode.getAllComments()) {
          const { end, start } = sourceCode.getLoc(comment);

          /*
           * A shebang is a comment to ESLint, but neither a `//` line nor a
           * place TypeScript reads a suppression.
           */
          if (start.line === 1 && sourceCode.text.startsWith("#!")) {
            continue;
          }

          /*
           * TypeScript reads a suppression in any kind of comment, own-line or
           * after code, a doc or license block included, and on the comment's
           * last line.
           */
          const isTsSuppression = holdsTsSuppression(comment);

          if (isTsSuppression) {
            isReachStopped = false;
            reachedLine = end.line;
          }

          if (!isOwnLine({ comment, sourceCode })) {
            continue;
          }

          if (comment.type === "Block") {
            closeRun();

            /*
             * A suppression on a multi-line block's last line makes it a
             * directive block too, since starring it would move the directive
             * off the line TypeScript reads.
             */
            if (
              start.line !== end.line &&
              !/^[!*]/u.test(comment.value) &&
              !BLOCK_DIRECTIVE.test(comment.value) &&
              !DENO_TYPES_PRAGMA.test(comment.value) &&
              !JSX_PRAGMA.test(comment.value) &&
              !isTsSuppression &&
              !isStarredBlock(comment)
            ) {
              context.report({ loc: { end, start }, messageId: "bare" });
            }

            continue;
          }

          // A TypeScript suppression is one, however its name runs on.
          if (isTsSuppression || isLineDirective(comment.value)) {
            closeRun();
            continue;
          }

          if (
            run !== undefined &&
            sourceCode.getLoc(run.last).start.line === start.line - 1 &&
            sourceCode.getLoc(run.last).start.column === start.column &&
            partition?.test(comment.value) !== true
          ) {
            /*
             * The text between two lines of a run is a line break, then the
             * next line's indent.
             */
            run.lineBreak = sourceCode.text
              .slice(
                sourceCode.getRange(run.last)[1],
                sourceCode.getRange(comment)[0]
              )
              .replace(NOT_LINE_BREAK, "");

            run.comments.push(comment);
            run.last = comment;
            continue;
          }

          closeRun();

          run = {
            comments: [comment],
            first: comment,
            isUnderTsDirective: reachesTsDirective(start.line),
            last: comment,
            lineBreak: "",
          };
        }

        closeRun();
      },
    };
  },
  meta: {
    defaultOptions: [DEFAULT_OPTIONS],
    docs: {
      description:
        "require a comment of three lines or more to be a starred " +
        "`/* … */` block, not stacked `//` lines",
      recommended: true,
      url: ruleDocsUrl("long-comment-block"),
    },
    fixable: "code",

    /*
     * The rule reads JavaScript comments, so ESLint refuses to run it on a
     * language plugin's files, such as Markdown's, with a config error rather
     * than a crash inside the rule.
     */
    languages: ["js/js"],
    messages: {
      bare:
        "A block comment of more than one line puts `/*` and `*/` on lines " +
        "of their own and opens each line between them with `*`.",
      stacked:
        "A comment of {{count}} lines is a `/* … */` block with a `*` on " +
        "each line, not stacked `//` lines.",
    },
    schema: [
      {
        additionalProperties: false,
        properties: {
          minLines: { minimum: 2, type: "integer" },
          partitionPattern: { type: "string" },
        },
        type: "object",
      },
    ],
    type: "layout",
  },
};
