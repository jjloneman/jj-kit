import type { Rule, SourceCode } from "eslint";

import { type KitRule, ruleDocsUrl } from "./kit-rule.ts";
import { findVariable, type Node, unwrapType } from "./test-call.ts";

/** A call, with the parent ESLint sets on every node. */
type Call = { parent: Rule.Node } & Extract<Node, { type: "CallExpression" }>;

/** A call of a method, such as `text.replace("a", "b")`. */
type MethodCall = {
  /** The method, read off what it's called on. */
  callee: {
    /** The method's name. */
    property: Extract<Node, { type: "Identifier" }>;
  } & Extract<Node, { type: "MemberExpression" }>;
} & Call;

/** A `replace` call whose pattern is a string the file spells out. */
type StringReplace = {
  /** The method's name, which the suggestion changes. */
  method: Node;

  /** The string it looks for. */
  pattern: string;

  /** What it writes, or `undefined` when that can't be read. */
  replacement: string | undefined;

  /** What it's called on. */
  target: Node;
};

/**
 * The patterns that nearly always mean every match.
 *
 * - The single characters and the path steps are the ones CodeQL's
 *   `js/incomplete-sanitization` reports, as of 2026-12-28, since code
 *   replaces them to escape, clean or convert a whole string.
 *
 * - `\r\n` is the kit's own addition: CodeQL reads only a lone `\r` or `\n`.
 */
const EVERY_MATCH_PATTERNS: ReadonlySet<string> = new Set([
  "\t",
  "\n",
  "\r",
  "\r\n",
  "..",
  "../",
  "'",
  '"',
  "[",
  "]",
  "{",
  "}",
  "*",
  "/..",
  "/../",
  "\\",
  "&",
  "%",
  "<",
  ">",
  "|",
  "$",
]);

/** The patterns one call may remove alone, such as a trailing newline. */
const LONE_REMOVALS: ReadonlySet<string> = new Set(["\n", "\r\n", "%", "$"]);

/** Each opening mark a chain may strip, with the closing one that follows. */
const WRAPPERS: ReadonlyMap<string, string> = new Map([
  ['"', '"'],
  ["'", "'"],
  ["[", "]"],
  ["{", "}"],
]);

/** One or more URL escapes and nothing else, such as `%20`. */
const URL_ESCAPES = /^(?:%[\dA-F]{2})+$/iu;

/** The loops a call may repeat in. */
const LOOPS: ReadonlySet<string> = new Set([
  "DoWhileStatement",
  "ForInStatement",
  "ForOfStatement",
  "ForStatement",
  "WhileStatement",
]);

/** The methods that replace text, which a chain of replacements is made of. */
const REPLACE_METHODS: ReadonlySet<string> = new Set(["replace", "replaceAll"]);

/**
 * Finds the call chained onto another when it replaces text too, such as the
 * second in `text.replace("[", "").replace("]", "")`.
 *
 * - It reads through a cast between the two.
 *
 * @returns the call after it, or `undefined` when nothing replaces its result.
 */
function chainedReplace({
  call,
  sourceCode,
}: {
  /** The first call. */
  call: Call;

  /** The file's source. */
  sourceCode: SourceCode;
}): Call | undefined {
  const [member, next] = sourceCode
    .getAncestors(call)
    .toReversed()
    .filter((node) => unwrapType(node) === node);

  return member?.type === "MemberExpression" &&
    unwrapType(member.object) === call &&
    next !== undefined &&
    isReplace(next) &&
    next.callee === member
    ? next
    : undefined;
}

/**
 * Steps from one link of a method chain to the link before it, such as from
 * `text.trim()` to `text.trim`, then to `text`.
 *
 * @param node - the link.
 * @returns the link before it, or `undefined` where the chain starts.
 */
function innerValue(node: Node): Node | undefined {
  switch (node.type) {
    case "CallExpression": {
      return node.callee;
    }

    case "ChainExpression": {
      return node.expression;
    }

    case "MemberExpression": {
      return node.object;
    }

    default: {
      const value = unwrapType(node);

      return value === node ? undefined : value;
    }
  }
}

/**
 * Tells whether an expression names a variable declared in a part of the file.
 *
 * @returns whether it does; `false` for anything but a variable.
 */
function isDeclaredIn({
  node,
  place,
  sourceCode,
}: {
  /** The expression. */
  node: Node;

  /** The part to look in, such as a loop. */
  place: Node;

  /** The file's source. */
  sourceCode: SourceCode;
}): boolean {
  const name =
    node.type === "Identifier"
      ? findVariable({ identifier: node, sourceCode })?.defs[0]?.name
      : undefined;

  return (
    name !== undefined && isInside({ inner: name, outer: place, sourceCode })
  );
}

/**
 * Tells whether a loop reads something new each time round, so nothing carries
 * over between rounds.
 *
 * - A variable is new when the loop declares it, as it does `line` in
 *   `for (let line of lines)`.
 *
 * - A property is new when its object is, as in `row.name`, or when the loop
 *   declares its index, as in `lines[i]`.
 *
 * @returns whether it does.
 */
function isFreshEachTime({
  loop,
  node,
  sourceCode,
}: {
  /** The loop. */
  loop: Node;

  /** The variable or property. */
  node: Node;

  /** The file's source. */
  sourceCode: SourceCode;
}): boolean {
  if (node.type === "MemberExpression") {
    return (
      isFreshEachTime({ loop, node: unwrapType(node.object), sourceCode }) ||
      (node.computed &&
        isDeclaredIn({ node: node.property, place: loop, sourceCode }))
    );
  }

  // A `for`'s own variable, such as `let i = 0`, is set only once.
  const setOnce = loop.type === "ForStatement" ? loop.init : undefined;

  return (
    isDeclaredIn({ node, place: loop, sourceCode }) &&
    !(setOnce && isDeclaredIn({ node, place: setOnce, sourceCode }))
  );
}

/**
 * Tells whether a node lies within another.
 *
 * @returns whether it does.
 */
function isInside({
  inner,
  outer,
  sourceCode,
}: {
  /** The node to look for. */
  inner: Node;

  /** The node to look in. */
  outer: Node;

  /** The file's source. */
  sourceCode: SourceCode;
}): boolean {
  const [start, end] = sourceCode.getRange(inner);
  const [from, to] = sourceCode.getRange(outer);

  return from <= start && end <= to;
}

/**
 * Tells whether a node is a loop that runs a call each time round, not only
 * once, as a `for`'s first part and the list a `for…of` reads are.
 *
 * @returns whether it is.
 */
function isLoopOver({
  call,
  node,
  sourceCode,
}: {
  /** The call. */
  call: Call;

  /** The node, a loop or not. */
  node: Node;

  /** The file's source. */
  sourceCode: SourceCode;
}): boolean {
  let runOnce: Node | null | undefined;

  if (node.type === "ForStatement") {
    runOnce = node.init;
  } else if (node.type === "ForInStatement" || node.type === "ForOfStatement") {
    runOnce = node.right;
  }

  return (
    LOOPS.has(node.type) &&
    !(runOnce && isInside({ inner: call, outer: runOnce, sourceCode }))
  );
}

/**
 * Tells whether code nearly always means a replacement everywhere: its pattern
 * is a listed one, or either side is a URL escape.
 *
 * - An empty pattern never is, since `replaceAll` would write between every
 *   two characters.
 *
 * @returns whether it does.
 */
function isMeantEverywhere({ pattern, replacement }: StringReplace): boolean {
  return (
    EVERY_MATCH_PATTERNS.has(pattern) ||
    URL_ESCAPES.test(pattern) ||
    (pattern !== "" && URL_ESCAPES.test(replacement ?? ""))
  );
}

/**
 * Tells whether a call replaces one match each time round a loop, as
 * `for (const value of values) text = text.replace("*", value)` does.
 *
 * - `replaceAll` isn't the same there: the first round would fill in every
 *   mark, and leave none for the next value.
 *
 * @returns whether it's in a loop and its result goes back into what it reads.
 */
function isRepeated({
  call,
  sourceCode,
}: {
  /** The call. */
  call: Call;

  /** The file's source. */
  sourceCode: SourceCode;
}): boolean {
  const outward: Node[] = [call, ...sourceCode.getAncestors(call).toReversed()];

  // What takes the result of the whole chain the call is a link of.
  const taker = outward.find(
    (node, index) => index > 0 && innerValue(node) !== outward[index - 1]
  );

  if (taker?.type !== "AssignmentExpression" || taker.operator !== "=") {
    return false;
  }

  const assigned = sourceCode.getText(taker.left);
  let source = innerValue(call);

  while (source && sourceCode.getText(source) !== assigned) {
    source = innerValue(source);
  }

  // The nearest loop that repeats it, or function, whichever comes first.
  const around = outward.find(
    (node) =>
      node.type.includes("Function") || isLoopOver({ call, node, sourceCode })
  );

  return (
    source !== undefined &&
    around !== undefined &&
    LOOPS.has(around.type) &&
    !isFreshEachTime({ loop: around, node: source, sourceCode })
  );
}

/**
 * Tells whether a call replaces text, by `replace` or `replaceAll`.
 *
 * @param node - the expression.
 * @returns whether it does.
 */
function isReplace(node: Node): node is MethodCall {
  return (
    node.type === "CallExpression" &&
    node.callee.type === "MemberExpression" &&
    !node.callee.computed &&
    node.callee.property.type === "Identifier" &&
    REPLACE_METHODS.has(node.callee.property.name)
  );
}

/**
 * Tells whether a call removes one mark on purpose: a lone newline, `%` or
 * `$`, or half of a pair around the text, such as `[` then `]`.
 *
 * @returns whether it does.
 */
function isSingleRemoval({
  call,
  replace,
  sourceCode,
}: {
  /** The call. */
  call: Call;

  /** What the call replaces. */
  replace: StringReplace;

  /** The file's source. */
  sourceCode: SourceCode;
}): boolean {
  if (replace.replacement !== "") {
    return false;
  }

  const before = unwrapType(replace.target);
  const after = chainedReplace({ call, sourceCode });
  const previous = readReplace({ node: before, sourceCode });
  const next = after && readReplace({ node: after, sourceCode });

  if (!isReplace(before) && after === undefined) {
    return LONE_REMOVALS.has(replace.pattern);
  }

  return (
    (previous?.replacement === "" &&
      WRAPPERS.get(previous.pattern) === replace.pattern) ||
    (next?.replacement === "" && WRAPPERS.get(replace.pattern) === next.pattern)
  );
}

/**
 * Reads a `replace` call whose pattern is a string.
 *
 * @returns its parts, or `undefined` for any other expression.
 */
function readReplace({
  node,
  sourceCode,
}: {
  /** The expression. */
  node: Node;

  /** The file's source. */
  sourceCode: SourceCode;
}): StringReplace | undefined {
  if (
    !isReplace(node) ||
    node.callee.property.name !== "replace" ||
    node.arguments.length !== 2
  ) {
    return undefined;
  }

  const [pattern, replacement] = node.arguments.map((argument) =>
    readText({ node: argument, sourceCode })
  );

  return pattern === undefined
    ? undefined
    : {
        method: node.callee.property,
        pattern,
        replacement,
        target: node.callee.object,
      };
}

/**
 * Reads a string the file spells out: a literal, a template with nothing to
 * fill in, a `+` of them, or a `const` set to one.
 *
 * @returns the string, or `undefined` when it can't be read.
 */
function readText({
  isConstRead = true,
  node,
  sourceCode,
}: {
  /** Whether to read a `const`, one step only, so a cycle can't form. */
  isConstRead?: boolean;

  /** The expression. */
  node: Node;

  /** The file's source. */
  sourceCode: SourceCode;
}): string | undefined {
  const value = unwrapType(node);

  switch (value.type) {
    case "BinaryExpression": {
      const left = readText({ isConstRead, node: value.left, sourceCode });
      const right = readText({ isConstRead, node: value.right, sourceCode });

      return value.operator === "+" && left !== undefined && right !== undefined
        ? left + right
        : undefined;
    }

    case "Identifier": {
      const definition = isConstRead
        ? findVariable({ identifier: value, sourceCode })?.defs[0]
        : undefined;

      return definition?.type === "Variable" &&
        definition.parent.kind === "const" &&
        definition.node.id.type === "Identifier" &&
        definition.node.init
        ? readText({
            isConstRead: false,
            node: definition.node.init,
            sourceCode,
          })
        : undefined;
    }

    case "Literal": {
      return typeof value.value === "string" ? value.value : undefined;
    }

    case "TemplateLiteral": {
      return value.expressions.length === 0
        ? value.quasis.map((part) => part.value.cooked).join("")
        : undefined;
    }

    default: {
      return undefined;
    }
  }
}

/**
 * Reports a `.replace` whose string pattern is one that code nearly always
 * means to replace everywhere, such as `text.replace("\n", "\r\n")`, since a
 * string pattern changes only the first match.
 *
 * - It reads no types, so it goes by the pattern alone, and suggests
 *   `replaceAll` rather than fixing, since that changes what the code does.
 */
export const NO_FIRST_ONLY_REPLACE: KitRule = {
  /**
   * Checks each call.
   *
   * @param context - the rule's context, from ESLint.
   * @returns the rule's listeners.
   */
  create(context: Rule.RuleContext): Rule.RuleListener {
    const { sourceCode }: { sourceCode: SourceCode } = context;

    return {
      /**
       * Reports a call that changes only the first match of such a pattern.
       *
       * @param call - the call, a `replace` or not.
       */
      CallExpression(call): void {
        const replace = readReplace({ node: call, sourceCode });

        if (
          replace === undefined ||
          !isMeantEverywhere(replace) ||
          isSingleRemoval({ call, replace, sourceCode }) ||
          isRepeated({ call, sourceCode })
        ) {
          return;
        }

        const data = { pattern: JSON.stringify(replace.pattern) };

        context.report({
          data,
          messageId: "firstOnly",
          node: replace.method,
          suggest: [
            {
              data,
              fix: (fixer): Rule.Fix =>
                fixer.replaceText(replace.method, "replaceAll"),
              messageId: "replaceAll",
            },
          ],
        });
      },
    };
  },
  meta: {
    docs: {
      description:
        "Disallow a `.replace` that changes only the first match of a string code nearly always replaces everywhere.",
      recommended: true,
      url: ruleDocsUrl("no-first-only-replace"),
    },
    hasSuggestions: true,

    // It reads JavaScript's calls, so ESLint refuses it, naming the rule, on a
    // file another language plugin parses.
    languages: ["js/js"],
    messages: {
      firstOnly:
        "This replaces only the first {{pattern}}. Use `replaceAll`, or, when only the first is meant, disable this rule here and say why.",
      replaceAll: "Replace every {{pattern}} with `replaceAll`.",
    },
    schema: [],
    type: "problem",
  },
};
