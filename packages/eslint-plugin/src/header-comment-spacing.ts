import type { AST, Rule, SourceCode } from "eslint";

import { type KitRule, ruleDocsUrl } from "./kit-rule.ts";

/** The parts of a call the rule reads. */
type Call = {
  /** The call's arguments. */
  arguments: {
    /** The argument's node type. */
    type: string;
  }[];

  /** What's called. */
  callee: {
    /** An identifier's name. */
    name?: string;

    /** The callee's node type. */
    type: string;
  };

  /** The node's type, `CallExpression`. */
  type: string;
};

/**
 * A comment as ESLint hands it back, named through `SourceCode` so the plugin
 * needs no `@types/estree` of its own.
 */
type Comment = ReturnType<SourceCode["getAllComments"]>[number];

/** The parts of a program's statement the rule reads. */
type Statement = {
  /** A variable declaration's declarators, of which it has at least one. */
  declarations?: [
    {
      /** The declarator's initial value, `null` when it has none. */
      init: Call | null;
    },
  ];

  /** A directive prologue's text, such as `use strict`, on its statements. */
  directive?: string;

  /** Where the statement starts and ends in the source. */
  loc: AST.SourceLocation;

  /** The statement's node type. */
  type: string;
};

/**
 * The end of a directive's name: no word character or hyphen after it, so
 * `prettier-ignore` doesn't match `prettier-ignore-me`.
 */
const WORD_END = String.raw`(?![\w-])`;

/** ESLint's and oxlint's directive for the next line. */
const DISABLE_NEXT_LINE = String.raw`(?:eslint|oxlint)-disable-next-line`;

/** The end of ESLint's and oxlint's keyword: whitespace or the text's end. */
const KEYWORD_END = String.raw`(?:\s|$)`;

/**
 * TypeScript's `@ts-expect-error` and `@ts-ignore`, with no boundary after the
 * name, since TypeScript's own pattern has none.
 */
const TS_SUPPRESSION = "@ts-(?:expect-error|ignore)";

/** Prettier's `prettier-ignore`. */
const PRETTIER_IGNORE = `prettier-ignore${WORD_END}`;

/** Istanbul's, V8's and c8's `ignore next`, before `WORD_END`. */
const COVERAGE_IGNORE_NEXT = String.raw`(?:istanbul|[vc]8)\s+ignore\s+next`;

/**
 * Biome's and Deno's suppressions of the next line, before `WORD_END`, which
 * keeps out their file-wide `biome-ignore-all` and `deno-lint-ignore-file`.
 */
const OTHER_IGNORE = "(?:biome|deno-lint)-ignore";

/** TSLint's suppression of the next line, before `WORD_END`. */
const TSLINT_NEXT_LINE = "tslint:disable-next-line";

/**
 * A block comment's opening text that makes it a directive for the line under
 * it, which belongs to the import and moves with it: after any whitespace and
 * `*`, so a `/** @ts-ignore *\/` counts.
 */
const NEXT_LINE_DIRECTIVE = new RegExp(
  String.raw`^[\s*]*(?:` +
    [
      DISABLE_NEXT_LINE + KEYWORD_END,
      TS_SUPPRESSION,
      PRETTIER_IGNORE,
      COVERAGE_IGNORE_NEXT + WORD_END,
      OTHER_IGNORE + WORD_END,
      TSLINT_NEXT_LINE + WORD_END,
    ].join("|") +
    ")",
  "u"
);

/**
 * An `eslint-disable` or `eslint-enable` directive, at which perfectionist
 * stops walking up a node's comments, as its `getEslintDisabledRules` matches
 * one: the keyword alone, or a literal space and its rules, so a tab or a line
 * break after the keyword doesn't count.
 */
const ESLINT_TOGGLE = /^eslint-(?:disable|enable)(?: [\s\S]+)?$/u;

/**
 * A JSDoc tag that makes a doc comment the file's own, as JSDoc's `@file`,
 * `@fileoverview`, `@overview`, `@module`, `@license` and `@copyright` do,
 * where a block tag starts: first on one of the comment's lines, after any
 * whitespace and `*`, so a scoped package such as `@module/core` or the word
 * in prose doesn't count.
 */
const FILE_TAG =
  /^[\s*]*@(?:file(?:overview)?|overview|module|license|copyright)(?![\w/-])/mu;

/** The `--` before a directive's justification, as perfectionist cuts it. */
const JUSTIFICATION = /\s-{2,}\s/u;

/** The first line break in a text, as ESLint counts lines. */
const LINE_BREAK = /\r\n|[\n\r\u2028\u2029]/u;

/**
 * Finds the comments `perfectionist/sort-imports` moves with a statement: the
 * run above it, each ending on the line right above the next, as its
 * `getNodeRange` walks them, up to a blank line or an `eslint-disable` or
 * `eslint-enable` comment.
 *
 * @returns the run, top to bottom.
 */
function attachedComments({
  sourceCode,
  statement,
}: {
  /** The file's source. */
  sourceCode: SourceCode;

  /** The program's first statement after its directive prologue. */
  statement: Statement;
}): Comment[] {
  /*
   * Every comment before the statement but a shebang and one after code on
   * its own line, as perfectionist's `getCommentsBefore` keeps them.
   *
   * - ESLint hands a shebang back as a `Shebang` comment, which its types
   *   leave out, so the type is read as a plain string.
   */
  const comments = sourceCode
    .getCommentsBefore(statement as unknown as AST.Token)
    .filter(
      (comment) =>
        (comment.type as string) !== "Shebang" &&
        sourceCode.getTokenBefore(comment)?.loc.end.line !==
          (comment.loc as AST.SourceLocation).start.line
    );
  const run: Comment[] = [];
  let anchorLine = statement.loc.start.line;
  for (const comment of comments.toReversed()) {
    // ESLint gives every comment it parses a `loc`.
    const loc = comment.loc as AST.SourceLocation;
    if (isEslintToggle(comment.value) || loc.end.line !== anchorLine - 1) {
      break;
    }
    run.unshift(comment);
    anchorLine = loc.start.line;
  }
  return run;
}

/**
 * Finds the program's first statement after its directive prologue, such as
 * `"use strict";` or `"use client";`.
 *
 * @param body - the program's statements.
 * @returns the statement, or `undefined` in a file with none.
 */
function firstStatement(body: readonly Statement[]): Statement | undefined {
  return body.find((statement) => statement.directive === undefined);
}

/**
 * Tells whether a comment's text is an `eslint-disable` or `eslint-enable`
 * directive, as perfectionist reads it: cut before any justification, then
 * trimmed.
 *
 * @param text - the comment's value.
 * @returns whether perfectionist stops its walk at the comment.
 */
function isEslintToggle(text: string): boolean {
  const justification = JUSTIFICATION.exec(text);
  const directive =
    justification === null ? text : text.slice(0, justification.index);
  return ESLINT_TOGGLE.test(directive.trim());
}

/**
 * Tells whether a statement is one `perfectionist/sort-imports` sorts, as its
 * 5.14.0 registers them: an import, a TypeScript `import x = require()`, or a
 * variable declaration whose first declarator is `require("<literal>")`.
 *
 * @param statement - the program's first statement.
 * @returns whether the sorter can move it.
 */
function isSortedImport(statement: Statement): boolean {
  if (
    statement.type === "ImportDeclaration" ||
    statement.type === "TSImportEqualsDeclaration"
  ) {
    return true;
  }
  if (statement.type !== "VariableDeclaration") {
    return false;
  }

  // A variable declaration always has a declarator.
  const [{ init }] = statement.declarations as [{ init: Call | null }];
  return (
    init?.type === "CallExpression" &&
    init.callee.type === "Identifier" &&
    init.callee.name === "require" &&
    init.arguments[0]?.type === "Literal"
  );
}

/**
 * Wants a blank line between a file's header block comment and its first
 * import, which `perfectionist/sort-imports` would otherwise move with that
 * import when another sorts above it.
 *
 * - It reads the run of comments the sorter attaches to the first import, and
 *   reports the lowest block comment in it that isn't a directive for the
 *   line under it, such as `eslint-disable-next-line`, which belongs to the
 *   import.
 *
 * - The fix rewrites the run from its top to the reported comment, adding a
 *   line break: it starts where the sorter's own fix starts and ends sooner,
 *   so ESLint applies it first when both report in one `--fix` pass, while an
 *   insert inside the sorter's range would be dropped.
 */
export const HEADER_COMMENT_SPACING: KitRule = {
  /**
   * Checks the comments above the program's first statement.
   *
   * @param context - the rule's context, from ESLint.
   * @returns the rule's listeners.
   */
  create(context: Rule.RuleContext): Rule.RuleListener {
    const { sourceCode } = context;
    return {
      /**
       * Reports the header above the program's first import, if any.
       *
       * @param program - the file's program node.
       */
      Program(program): void {
        const statement = firstStatement(
          program.body as unknown as Statement[]
        );
        if (statement === undefined || !isSortedImport(statement)) {
          return;
        }
        const run = attachedComments({ sourceCode, statement });
        const blocks = run.filter(
          (comment) =>
            comment.type === "Block" && !NEXT_LINE_DIRECTIVE.test(comment.value)
        );
        const lowest = blocks.at(-1);

        /*
         * The lowest doc comment above a `require` declaration documents the
         * constant, such as its `@type`, so it stays attached, and the header
         * is the block above it.
         *
         * - One with a file-level tag, such as `@file`, opening one of its
         *   lines is the file's header.
         */
        const isDeclarationDoc =
          statement.type === "VariableDeclaration" &&
          lowest !== undefined &&
          lowest.value.startsWith("*") &&
          !FILE_TAG.test(lowest.value);
        const header = isDeclarationDoc ? blocks.at(-2) : lowest;
        if (header === undefined) {
          return;
        }

        // The header is in the run, so the run has a top.
        const [top = header] = run;
        const { text } = sourceCode;
        const [start] = top.range as AST.Range;
        const [, end] = header.range as AST.Range;

        // The walk puts what follows the header on the line below it, so a
        // line break always comes next.
        const rest = text.slice(end);
        const breakStart = rest.search(LINE_BREAK);
        const lineBreak = rest.startsWith("\r\n", breakStart)
          ? "\r\n"
          : rest.charAt(breakStart);

        context.report({
          fix: (fixer) =>
            fixer.replaceTextRange(
              [start, end],
              text.slice(start, end) + lineBreak
            ),
          loc: header.loc as AST.SourceLocation,
          messageId: "missing",
        });
      },
    };
  },
  meta: {
    docs: {
      description:
        "Require a blank line between a file's header comment and its first import.",
      recommended: true,
      url: ruleDocsUrl("header-comment-spacing"),
    },
    fixable: "whitespace",

    // It reads JavaScript's comments and statements, so ESLint refuses it,
    // naming the rule, on a file another language plugin parses.
    languages: ["js/js"],
    messages: {
      missing:
        "Expected a blank line between the file's header comment and its first import, which `sort-imports` would move it with.",
    },
    schema: [],
    type: "layout",
  },
};
