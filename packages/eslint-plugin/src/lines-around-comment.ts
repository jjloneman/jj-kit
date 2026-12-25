import type { AST, Rule, SourceCode } from "eslint";

import { createRequire } from "node:module";

import { type KitRule, ruleDocsUrl } from "./kit-rule.ts";

/** The parts of stylistic's `lines-around-comment` the rule reads. */
type LinesAroundComment = {
  /** Builds the rule's listeners for one file. */
  create: Rule.RuleModule["create"];

  /** The rule's metadata. */
  meta: {
    /** The rule's messages, keyed by ID. */
    messages: Record<string, string>;

    /** The rule's options schema, which the kit rule reuses. */
    schema: Rule.RuleMetaData["schema"];
  };
};

/** The parts of a syntax node the rule reads, JSX's included. */
type TreeNode = {
  /** A JSX opening element's attributes, in source order. */
  attributes?: { range: AST.Range }[];

  /** Where the node starts and ends in the source. */
  range: AST.Range;

  /** The node's type, such as `JSXOpeningElement`. */
  type: string;
};

/**
 * The ID of stylistic's report of a missing blank line above a comment, the
 * one report the rule may drop.
 */
export const BEFORE = "before";

/**
 * The punctuators after which Prettier keeps a blank line, so a comment under
 * one still needs it: those that end an item, a statement or a list, and those
 * a member chain breaks before.
 */
const CLOSERS: ReadonlySet<string> = new Set([
  ",",
  ";",
  "?.",
  ".",
  "...",
  ")",
  "]",
  "}",
]);

/**
 * The nodes whose items Prettier joins with no blank line, so a comment after
 * one of their commas can't keep one: type parameters, type arguments and a
 * sequence expression.
 */
const JOINED_LISTS: ReadonlySet<string> = new Set([
  "SequenceExpression",
  "TSTypeParameterDeclaration",
  "TSTypeParameterInstantiation",
]);

/**
 * The `require` that `linesAroundComment` loads stylistic with, the first time
 * ESLint reads the rule rather than when the plugin loads.
 *
 * - It's an optional peer, so a repo that uses only the plugin's other rules
 *   needn't install it.
 *
 * - `create` is synchronous, so it can't `await import()`; Node 26 loads
 *   stylistic's ESM build through `require`.
 */
const REQUIRE = createRequire(import.meta.url);

/**
 * The words that join two operands, as an operator does, after which Prettier
 * deletes a blank line.
 */
const WORD_OPERATORS: ReadonlySet<string> = new Set([
  "as",
  "in",
  "instanceof",
  "satisfies",
]);

/**
 * Finds stylistic's `lines-around-comment`, which the rule runs inside it.
 *
 * @returns the rule.
 */
export function linesAroundComment(): LinesAroundComment {
  const { rules } = REQUIRE("@stylistic/eslint-plugin") as {
    /** The plugin's rules, keyed by name. */
    rules: Record<"lines-around-comment", LinesAroundComment>;
  };

  return rules["lines-around-comment"];
}

/**
 * Tells whether a comment opens a value or a list, right under the token that
 * leaves it open, where Prettier deletes any blank line above it.
 *
 * @returns whether the comment needs no blank line above it.
 */
export function opensValue({
  comment,
  sourceCode,
}: {
  /** The comment, such as one stylistic reported. */
  comment: AST.Token;

  /** The file's source. */
  sourceCode: SourceCode;
}): boolean {
  // A comment with a token before it lies inside the program, so some node
  // always encloses it.
  const enclosing = sourceCode.getNodeByRangeIndex(
    comment.range[0]
  ) as TreeNode;

  return sourceCode
    .getTokensBefore(comment, { count: 1 })
    .some((token) => leavesOpen({ comment, enclosing, sourceCode, token }));
}

/**
 * Tells whether a token is the last of the innermost node holding it, so it
 * ends an operand rather than opening one.
 *
 * - That's a postfix `!`, `++` or `--`, a `>` that closes type arguments, the
 *   `:` of a `case` with no statements, or a variable named `as`, after which
 *   Prettier keeps a blank line.
 *
 * @returns whether the token ends its node.
 */
function endsNode({
  sourceCode,
  token,
}: {
  /** The file's source. */
  sourceCode: SourceCode;

  /** The token before the comment. */
  token: AST.Token;
}): boolean {
  // A token lies inside the program, so some node always holds it.
  const node = sourceCode.getNodeByRangeIndex(token.range[0]) as TreeNode;

  return node.range[1] === token.range[1];
}

/**
 * Tells whether a token leaves a value or a list open on the line before a
 * comment.
 *
 * @returns whether Prettier deletes a blank line after it.
 */
function leavesOpen({
  comment,
  enclosing,
  sourceCode,
  token,
}: {
  /** The comment under the token. */
  comment: AST.Token;

  /** The innermost node around the comment. */
  enclosing: TreeNode;

  /** The file's source. */
  sourceCode: SourceCode;

  /** The token before the comment. */
  token: AST.Token;
}): boolean {
  switch (token.type) {
    // An element's name before its first attribute, not a bare attribute.
    case "JSXIdentifier": {
      return (enclosing.attributes ?? []).every(
        ({ range }) => range[0] > comment.range[0]
      );
    }

    case "Punctuator": {
      return token.value === ","
        ? JOINED_LISTS.has(enclosing.type)
        : !CLOSERS.has(token.value) && !endsNode({ sourceCode, token });
    }

    // A template's `${`, not its closing backtick.
    case "Template": {
      return token.value.endsWith("${");
    }

    default: {
      return (
        WORD_OPERATORS.has(token.value) && !endsNode({ sourceCode, token })
      );
    }
  }
}

/**
 * Wants a blank line above a comment, as `@stylistic/lines-around-comment`
 * does, except where the comment opens a value or a list, where Prettier
 * deletes one.
 *
 * - It runs stylistic's own rule inside it, on the same options, and drops only
 *   its `before` reports on such a comment; every other report passes through,
 *   fix and all, so a report of another shape keeps stylistic's behavior.
 *
 * - Such a comment sits right under `=`, `(`, `{`, `[`, `<`, `=>`, `:`, a
 *   template's `${`, an operator, `as`, `satisfies`, `in` or `instanceof`, a
 *   comma between type parameters or type arguments, or a JSX element's name,
 *   unless that token ends its node, such as a postfix `!` or `++`.
 */
export const LINES_AROUND_COMMENT: KitRule = {
  /**
   * Runs stylistic's rule, reporting through this one.
   *
   * @param context - the rule's context, from ESLint.
   * @returns the inner rule's listeners.
   */
  create(context: Rule.RuleContext): Rule.RuleListener {
    const { sourceCode } = context;

    /*
     * ESLint freezes the context, so the inner rule gets one that inherits
     * from it with only `report` replaced.
     */
    const inner = Object.create(context, {
      report: {
        value: (descriptor: Rule.ReportDescriptor): void => {
          const isDropped =
            "messageId" in descriptor &&
            descriptor.messageId === BEFORE &&
            "node" in descriptor &&
            opensValue({
              comment: descriptor.node as unknown as AST.Token,
              sourceCode,
            });

          if (!isDropped) {
            context.report(descriptor);
          }
        },
      },
    }) as Rule.RuleContext;

    return linesAroundComment().create(inner);
  },
  meta: {
    docs: {
      description:
        "Require a blank line above a comment, unless it opens a value or a list.",
      recommended: false,
      url: ruleDocsUrl("lines-around-comment"),
    },
    fixable: "whitespace",

    // It reads JavaScript's comments and tokens, so ESLint refuses it, naming
    // the rule, on a file another language plugin parses.
    languages: ["js/js"],
    messages: {
      after: "Expected line after comment.",
      before: "Expected line before comment.",
    },

    /**
     * Takes stylistic's own schema, so the rule takes its options unchanged.
     *
     * - Without stylistic it's `false`, no validation, so a tool that reads
     *   every rule's meta, such as a config inspector, still loads the plugin;
     *   turning the rule on then fails in `create`, naming the package.
     *
     * @returns the schema.
     */
    get schema(): Rule.RuleMetaData["schema"] {
      try {
        return linesAroundComment().meta.schema;
      } catch {
        return false;
      }
    },
    type: "layout",
  },
};
