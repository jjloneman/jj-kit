import type { AST, Rule, SourceCode } from "eslint";

import { type KitRule, ruleDocsUrl } from "./kit-rule.ts";
import { hasJsxPragma, TS_PRAGMA } from "./long-comment-block.ts";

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

/** Where a node sits in the source, as ESLint gives every node. */
type Located = {
  /** Where it starts and ends, by line and column. */
  loc: AST.SourceLocation;

  /** Where it starts and ends, by offset. */
  range: AST.Range;
};

/** What the rule names in its message: the statement and the sorter. */
type Sorted = {
  /** The kind of statement, as the message names it. */
  kind: "declaration" | "import" | "re-export";

  /** The perfectionist rule that moves it. */
  sorter: "sort-exports" | "sort-imports" | "sort-modules";
};

/** The parts of a program's statement the rule reads. */
type Statement = {
  /** An export's declaration, `null` on an export list. */
  declaration?: null | Statement;

  /** A variable declaration's declarators, of which it has at least one. */
  declarations?: [
    {
      /** The declarator's initial value, `null` when it has none. */
      init: Call | null;
    },
  ];

  /** A class's decorators, in source order. */
  decorators?: Located[];

  /** A directive prologue's text, such as `use strict`, on its statements. */
  directive?: string;

  /** A declaration's name, `null` on an anonymous default export. */
  id?: null | object;

  /** An export's module, `null` on an export of local names. */
  source?: null | object;

  /** The statement's node type. */
  type: string;
} & Located;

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
 * The tags that make a doc comment the file's own: JSDoc's `@file`,
 * `@fileoverview` (or Closure's `@fileOverview`), `@overview`, `@module`,
 * `@license` and `@copyright`; TSDoc's `@packageDocumentation`; and the
 * pragmas tools read from a file's first docblock, Jest's and Vitest's test
 * environment and Prettier's `@format` and `@prettier`.
 */
const FILE_TAG_NAMES = [
  "file(?:[Oo]verview)?",
  "overview",
  "module",
  "license",
  "copyright",
  "packageDocumentation",
  "jest-environment",
  "vitest-environment",
  "format",
  "prettier",
].join("|");

/**
 * A tag by `FILE_TAG_NAMES` where a block tag starts: first on one of the
 * comment's lines, after any whitespace and `*`, so a scoped package such as
 * `@module/core` or the word in prose doesn't count.
 */
const FILE_TAG = new RegExp(
  String.raw`^[\s*]*@(?:${FILE_TAG_NAMES})(?![\w/-])`,
  "mu"
);

/**
 * TypeScript's triple-slash pragmas, `/// <reference … />`,
 * `/// <amd-dependency … />` and `/// <amd-module … />`, in a `//` comment's
 * text, as its `tripleSlashXMLCommentStartRegEx` reads them: the name, then
 * whitespace, then `/>` later on the line.
 *
 * - TypeScript lowercases the name, which the `i` flag matches here, since no
 *   letter of these names folds from another character, as `s` does from `ſ`.
 */
const TRIPLE_SLASH_PRAGMA =
  /^\/\s*<(?:reference|amd-dependency|amd-module)\s.*?\/>/iu;

/**
 * TypeScript's `@ts-check` and `@ts-nocheck` in a `//` or `///` comment's
 * text, right after the slashes and any whitespace, as its
 * `singleLinePragmaRegEx` reads them.
 */
const TS_LINE_PRAGMA = new RegExp(String.raw`^\/?\s*${TS_PRAGMA}`, "u");

/**
 * The declarations `perfectionist/sort-modules` sorts when they have a name,
 * as its 5.14.0 `compute-node-details.js` gives them a selector.
 */
const MODULE_DECLARATIONS: ReadonlySet<string> = new Set([
  "ClassDeclaration",
  "FunctionDeclaration",
  "TSDeclareFunction",
  "TSEnumDeclaration",
  "TSInterfaceDeclaration",
  "TSTypeAliasDeclaration",
]);

/** The `--` before a directive's justification, as perfectionist cuts it. */
const JUSTIFICATION = /\s-{2,}\s/u;

/** The first line break in a text, as ESLint counts lines. */
const LINE_BREAK = /\r\n|[\n\r\u2028\u2029]/u;

/**
 * Tells whether a comment is a directive for the line under it, by
 * `NEXT_LINE_DIRECTIVE`, which `max-comment-length`'s fix reads too, to keep
 * such a directive's comment on one line.
 *
 * @param value - the comment's text, after its `//` or `/*`.
 * @returns whether the comment is one.
 */
export function isNextLineDirective(value: string): boolean {
  return NEXT_LINE_DIRECTIVE.test(value);
}

/**
 * Finds the comments a perfectionist sorter moves with a statement: the run
 * above it, each ending on the line right above the next, as its
 * `getNodeRange` walks them, up to a blank line or an `eslint-disable` or
 * `eslint-enable` comment.
 *
 * - A class whose decorators come before its `export`, as `@d export class`,
 *   is walked from its first decorator, since the export's own range starts
 *   after them; `getNodeRange` also takes a comment between the decorators
 *   and `export`, which is never a file's header, so it isn't read.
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
  const [decorator] = (statement.declaration ?? statement).decorators ?? [];

  const anchor =
    decorator !== undefined && decorator.range[0] < statement.range[0]
      ? decorator
      : statement;

  /*
   * Every comment before the statement but a shebang and one after code on
   * its own line, as perfectionist's `getCommentsBefore` keeps them.
   *
   * - ESLint hands a shebang back as a `Shebang` comment, which its types
   *   leave out, so the type is read as a plain string.
   */
  const comments = sourceCode
    .getCommentsBefore(anchor as unknown as AST.Token)
    .filter(
      (comment) =>
        (comment.type as string) !== "Shebang" &&
        sourceCode.getTokenBefore(comment)?.loc.end.line !==
          (comment.loc as AST.SourceLocation).start.line
    );

  const run: Comment[] = [];
  let anchorLine = anchor.loc.start.line;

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
 * Tells whether a comment can be the header above the first statement: a
 * block that isn't a directive for the line under it, or a `//` line that's
 * one of TypeScript's file pragmas, which stop working once moved below code.
 *
 * @param comment - a comment in the run above the first statement.
 * @returns whether the rule may report it.
 */
function isHeaderCandidate(comment: Comment): boolean {
  if (comment.type === "Block") {
    return !isNextLineDirective(comment.value);
  }

  return (
    TRIPLE_SLASH_PRAGMA.test(comment.value) ||
    TS_LINE_PRAGMA.test(comment.value)
  );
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
 * Finds which perfectionist sorter can move a statement, as 5.14.0 registers
 * them:
 *
 * - `sort-imports` an import, by `isSortedImport`;
 *
 * - `sort-exports` an `export * from` or an `export { … } from`, but not an
 *   export of local names;
 *
 * - `sort-modules` a named interface, type alias, enum, class or function,
 *   `declare function` included, bare or under `export` or `export default`,
 *   as its `compute-node-details.js` reads them; an anonymous default export,
 *   a namespace or a variable splits its sort instead.
 *
 * @param statement - the program's first statement.
 * @returns the statement's kind and sorter, or `undefined` when none moves it.
 */
function sortedStatement(statement: Statement): Sorted | undefined {
  if (isSortedImport(statement)) {
    return { kind: "import", sorter: "sort-imports" };
  }

  if (
    statement.type === "ExportAllDeclaration" ||
    (statement.type === "ExportNamedDeclaration" && statement.source !== null)
  ) {
    return { kind: "re-export", sorter: "sort-exports" };
  }

  // An export always has a `declaration`, `null` on an export list.
  const declaration =
    statement.type === "ExportNamedDeclaration" ||
    statement.type === "ExportDefaultDeclaration"
      ? (statement.declaration as null | Statement)
      : statement;

  return declaration !== null &&
    MODULE_DECLARATIONS.has(declaration.type) &&
    declaration.id !== null
    ? { kind: "declaration", sorter: "sort-modules" }
    : undefined;
}

/**
 * Wants a blank line between a file's header comment and its first import,
 * re-export or declaration, which perfectionist's `sort-imports`,
 * `sort-exports` or `sort-modules` would otherwise move with that statement
 * when another sorts above it.
 *
 * - It reads the run of comments the sorter attaches to the first statement,
 *   and reports the lowest one that's a block but not a directive for the
 *   line under it, such as `eslint-disable-next-line`, which belongs to the
 *   statement, or a `//` line that's one of TypeScript's file pragmas.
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
       * Reports the header above the program's first sorted statement, if
       * any.
       *
       * @param program - the file's program node.
       */
      Program(program): void {
        const statement = firstStatement(
          program.body as unknown as Statement[]
        );

        if (statement === undefined) {
          return;
        }

        const sorted = sortedStatement(statement);

        if (sorted === undefined) {
          return;
        }

        const run = attachedComments({ sourceCode, statement });
        const candidates = run.filter((comment) => isHeaderCandidate(comment));
        const lowest = candidates.at(-1);

        /*
         * The lowest doc comment above any statement but an `import`
         * documents it, as a `require`'s `@type`, a function's JSDoc or a
         * re-export's `@internal`, so it stays attached, and the header is the
         * candidate above it.
         *
         * - One holding a file-level tag, such as `@file`, opening one of its
         *   lines, or a JSX pragma, is the file's own.
         */
        const isStatementDoc =
          statement.type !== "ImportDeclaration" &&
          statement.type !== "TSImportEqualsDeclaration" &&
          lowest?.type === "Block" &&
          lowest.value.startsWith("*") &&
          !FILE_TAG.test(lowest.value) &&
          !hasJsxPragma(lowest.value);

        const header = isStatementDoc ? candidates.at(-2) : lowest;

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
          data: sorted,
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
        "Require a blank line between a file's header comment and its first import, re-export or declaration.",
      recommended: true,
      url: ruleDocsUrl("header-comment-spacing"),
    },
    fixable: "whitespace",

    // It reads JavaScript's comments and statements, so ESLint refuses it,
    // naming the rule, on a file another language plugin parses.
    languages: ["js/js"],
    messages: {
      missing:
        "Expected a blank line between the file's header comment and its first {{kind}}, which `{{sorter}}` would move it with.",
    },
    schema: [],
    type: "layout",
  },
};
