import type { AST, Rule, SourceCode } from "eslint";

/** The indent Prettier adds per level, two spaces, its default `tabWidth`. */
const INDENT = 2;

/**
 * The width a key must stay under for Prettier to keep a value beside it,
 * its `tabWidth` plus three, as `isObjectPropertyWithShortKey` in Prettier
 * 3.10.1 has it.
 */
const SHORT_KEY_WIDTH = INDENT + 3;

/** The binary operators, which Prettier breaks after. */
const BINARYISH: ReadonlySet<string> = new Set([
  "BinaryExpression",
  "LogicalExpression",
]);

/**
 * The containers Prettier writes each child of on a line of its own, a level
 * deeper: a block, a class body and a module's body.
 */
const BLOCKS: ReadonlySet<string> = new Set([
  "BlockStatement",
  "ClassBody",
  "StaticBlock",
  "TSEnumBody",
  "TSModuleBlock",
]);

/**
 * The parents of a binary whose later operands Prettier keeps at the
 * binary's indent, its `shouldNotIndent`, `shouldIndentIfInlining` and
 * `isInsideParenthesis` in Prettier 3.10.1.
 */
const FLAT_BINARY_PARENTS: ReadonlySet<string> = new Set([
  "AccessorProperty",
  "AssignmentExpression",
  "DoWhileStatement",
  "IfStatement",
  "JSXExpressionContainer",
  "Property",
  "PropertyDefinition",
  "ReturnStatement",
  "SwitchStatement",
  "ThrowStatement",
  "VariableDeclarator",
  "WhileStatement",
]);

/**
 * The parents whose own syntax holds a parenthesis, which Prettier keeps: a
 * call's arguments and a statement's head.
 */
const KEPT_PARENS: ReadonlySet<string> = new Set([
  "CallExpression",
  "CatchClause",
  "DoWhileStatement",
  "ForInStatement",
  "ForOfStatement",
  "ForStatement",
  "IfStatement",
  "ImportExpression",
  "NewExpression",
  "SwitchStatement",
  "WhileStatement",
  "WithStatement",
]);

/** The punctuators a callee can end with, before its arguments' `(`. */
const CALLEE_ENDS: ReadonlySet<string> = new Set(["?.", ")", "]"]);

/** The keywords whose statement's head opens with its own `(`. */
const HEAD_KEYWORDS: ReadonlySet<string> = new Set([
  "catch",
  "for",
  "if",
  "switch",
  "while",
  "with",
]);

/** The signs Prettier writes with no space before a unary's operand. */
const SIGNS: ReadonlySet<string> = new Set(["-", "+"]);

/** The punctuators Prettier writes no space after. */
const TIGHT_AFTER: ReadonlySet<string> = new Set([
  "!",
  "?.",
  ".",
  "...",
  "(",
  "[",
  "~",
]);

/** The nodes whose `:` Prettier writes with no space before it. */
const TIGHT_COLONS: ReadonlySet<string> = new Set([
  "Property",
  "TSTypeAnnotation",
]);

/** The punctuators Prettier writes no space before. */
const TIGHT_BEFORE: ReadonlySet<string> = new Set(["?.", ".", ")", "]"]);

/** A line's leading spaces and tabs, matched from where `lastIndex` sets. */
const LEADING_BLANKS = /[\t ]*/uy;

/**
 * The statements whose body Prettier indents a level when it isn't a block,
 * such as `if (x) return y;`.
 */
const BODIED: ReadonlySet<string> = new Set([
  "DoWhileStatement",
  "ForInStatement",
  "ForOfStatement",
  "ForStatement",
  "IfStatement",
  "LabeledStatement",
  "WhileStatement",
  "WithStatement",
]);

/** A class's fields, plain or `accessor`, laid out as a declarator is. */
const FIELDS: ReadonlySet<string> = new Set([
  "AccessorProperty",
  "PropertyDefinition",
]);

/** The functions, whose parameters Prettier may put one per line. */
const FUNCTIONS: ReadonlySet<string> = new Set([
  "ArrowFunctionExpression",
  "FunctionDeclaration",
  "FunctionExpression",
  "TSDeclareFunction",
  "TSEmptyBodyFunctionExpression",
]);

/**
 * The lists Prettier may put one item per line, a level deeper: elements,
 * properties, arguments and JSX's attributes and children.
 */
const LISTS: ReadonlySet<string> = new Set([
  "ArrayExpression",
  "ArrayPattern",
  "ImportExpression",
  "JSXElement",
  "JSXExpressionContainer",
  "JSXFragment",
  "JSXOpeningElement",
  "ObjectExpression",
  "ObjectPattern",
]);

/** The patterns a destructuring assignment binds. */
const PATTERNS: ReadonlySet<string> = new Set([
  "ArrayPattern",
  "ObjectPattern",
]);

/** The templates, which Prettier keeps beside their `=`, `:` or `=>`. */
const TEMPLATES: ReadonlySet<string> = new Set([
  "TaggedTemplateExpression",
  "TemplateLiteral",
]);

/** What Prettier can do between a node and its parent. */
type Edge =
  | {
      /**
       * It keeps the node beside what's before it, or the node is a
       * statement or a class member, which starts a line of its own.
       */
      kind: "glue" | "statement";
    }
  | {
      /** It can move the node to a line of its own, a level deeper. */
      kind: "break";

      /**
       * Where the text that moves with the node starts, when it's before the
       * node: a ternary's `?` or `:`, or a destructuring's closing bracket.
       */
      start?: number;
    };

/** The text that moves with a piece: from where it starts to the piece's end. */
type Glue = {
  /** Whether a line of the template it's in is fixed, so it can't move. */
  isFixed: boolean;

  /** Whether it spans lines Prettier joins, such as after an `=`. */
  isJoined: boolean;

  /** Where it starts, past any line comment. */
  start: number;

  /** Its width in code points, with each gap between tokens as one space. */
  width: number;
};

/**
 * Any AST node ESLint hands back, named through `SourceCode` so the plugin
 * needs no `@types/estree` of its own.
 */
type Node = Parameters<SourceCode["getScope"]>[0];

/** A node below the program, which has a parent. */
type Parented = { parent: Rule.Node } & Rule.Node;

/** The file's source code and a node in it, for the readers below. */
type Reading = {
  /** The node to read. */
  node: Rule.Node;

  /** The file's source code. */
  sourceCode: SourceCode;
};

/**
 * Measures how far a piece reaches once Prettier has formatted its line: a
 * floor on the column Prettier leaves it at, which is where it ends on
 * formatted code.
 *
 * - The piece moves with the text Prettier keeps it beside, such as
 *   `return `, a key under five columns, or the template it's in, back to the
 *   nearest point Prettier can break at, or to its statement's start.
 *
 * - Past such a point, that text goes on a line of its own, a level past the
 *   indent of the line it's on, which is never more than Prettier's.
 *
 * - `pnpm lint:fix` and a pre-commit hook run ESLint before Prettier, so a
 *   regex on a long unformatted line isn't reported, or split, when Prettier
 *   would wrap it to fit.
 *
 * @returns how far it reaches, and where it ends now, its widest line's
 *   width.
 */
export function reachOf({
  piece,
  sourceCode,
  unit,
}: {
  /** The literal, or a template's piece. */
  piece: Node;

  /** The file's source code. */
  sourceCode: SourceCode;

  /** What Prettier moves with the piece, which may be the piece itself. */
  unit: Rule.Node;
}): { reach: number; width: number } {
  const width = widthOf({ node: piece, sourceCode });
  let mover = templateAround({ node: unit, sourceCode }) ?? unit;
  let edge = edgeOf({ node: mover, sourceCode });

  while (edge.kind === "glue") {
    mover = (mover as Parented).parent;
    edge = edgeOf({ node: mover, sourceCode });
  }

  const statement = statementOf({ node: mover, sourceCode });
  const indent = indentOf({ node: statement, sourceCode });
  const start =
    edge.kind === "statement"
      ? statementStart({ node: statement, sourceCode })
      : withLeadingComments({
          index:
            ("start" in edge ? edge.start : undefined) ??
            sourceCode.getRange(mover)[0],
          sourceCode,
        });
  const glue = glueOf({
    end: sourceCode.getRange(piece)[1],
    sourceCode,
    start,
  });

  if (glue.isFixed) {
    return { reach: width, width };
  }

  const isOnStatementLine =
    sourceCode.getLocFromIndex(glue.start).line ===
    sourceCode.getLocFromIndex(statementStart({ node: statement, sourceCode }))
      .line;
  const lineIndent = isOnStatementLine
    ? indent
    : Math.min(
        indentAt({ index: glue.start, sourceCode }),
        indent +
          INDENT *
            levelsOnPath({
              from: mover,
              sourceCode,
              start: glue.start,
              top: statement,
            })
      );
  const isBroken =
    edge.kind === "break" &&
    glue.start === start &&
    !opensLine({ index: glue.start, sourceCode });
  const reach = lineIndent + (isBroken ? INDENT : 0) + glue.width;

  return { reach: glue.isJoined ? reach : Math.min(width, reach), width };
}

/**
 * Reads what Prettier can do between an assigned value, or its target, and
 * the declarator or assignment.
 *
 * - It breaks after the `=`, but never before a template, and a destructuring
 *   it breaks over lines keeps its closing bracket with the value, as
 *   Prettier 3.10.1's assignment layouts do.
 *
 * @returns the edge, a break with the bracket's start after a multi-line
 *   destructuring.
 */
function assignedEdge({
  isValue,
  node,
  sourceCode,
  target,
}: {
  /** Whether the node is the value, not the target. */
  isValue: boolean;

  /** The value or the target. */
  node: Rule.Node;

  /** The file's source code. */
  sourceCode: SourceCode;

  /** The declarator's name or the assignment's target. */
  target: Rule.Node;
}): Edge {
  if (!isValue || TEMPLATES.has(node.type)) {
    return { kind: "glue" };
  }

  const { end, start } = sourceCode.getLoc(target);

  return PATTERNS.has(target.type) && start.line !== end.line
    ? { kind: "break", start: sourceCode.getRange(target)[1] - 1 }
    : { kind: "break" };
}

/**
 * Reads what Prettier can do between a node and its parent, as Prettier
 * 3.10.1 lays each parent out.
 *
 * - A parent this doesn't name keeps its child beside what's before it, so
 *   that text is measured with the regex, the safe side on formatted code.
 *
 * @returns what Prettier can do there.
 */
function edgeOf({ node, sourceCode }: Reading): Edge {
  const parent = (node as Parented).parent;
  const { type } = parent;

  if (type === "Program" || BLOCKS.has(type)) {
    return { kind: "statement" };
  }

  if (type === "SwitchCase") {
    return { kind: parent.test === node ? "glue" : "statement" };
  }

  if (BODIED.has(type) && isBodyOf({ node, parent })) {
    return { kind: isStatementBody({ node, parent }) ? "statement" : "glue" };
  }

  if (FUNCTIONS.has(type)) {
    return functionEdge({ node, parent });
  }

  return expressionEdge({ node, parent, sourceCode });
}

/**
 * Reads what Prettier can do between a node and its expression parent.
 *
 * @returns what Prettier can do there.
 */
function expressionEdge({
  node,
  parent,
  sourceCode,
}: {
  /** The parent's parent, the parent to read. */
  parent: Rule.Node;
} & Reading): Edge {
  if (FIELDS.has(parent.type)) {
    return (parent as { value?: unknown }).value === node &&
      !TEMPLATES.has(node.type)
      ? { kind: "break" }
      : { kind: "glue" };
  }

  switch (parent.type) {
    case "AssignmentExpression": {
      return assignedEdge({
        isValue: parent.right === node,
        node,
        sourceCode,
        target: parent.left as Rule.Node,
      });
    }

    case "BinaryExpression":
    case "LogicalExpression":
    case "SequenceExpression": {
      return isFirstOperand({ node, parent })
        ? { kind: "glue" }
        : { kind: "break" };
    }

    case "CallExpression":
    case "NewExpression": {
      return { kind: parent.callee === node ? "glue" : "break" };
    }

    case "ConditionalExpression": {
      if (parent.test === node) {
        return { kind: "glue" };
      }

      // A branch always follows its `?` or `:`.
      const [operator] = sourceCode.getTokensBefore(node, {
        count: 1,
        filter: ({ value }) => value === "?" || value === ":",
      }) as [AST.Token];

      return { kind: "break", start: sourceCode.getRange(operator)[0] };
    }

    case "DoWhileStatement":
    case "ForStatement":
    case "IfStatement":
    case "SwitchStatement":
    case "WhileStatement": {
      return { kind: "break" };
    }

    case "MemberExpression": {
      return parent.computed && parent.property === node
        ? { kind: "break" }
        : { kind: "glue" };
    }

    case "Property": {
      return parent.value === node &&
        !keepsBesideKey({ property: parent, sourceCode })
        ? { kind: "break" }
        : { kind: "glue" };
    }

    case "ReturnStatement":
    case "ThrowStatement": {
      return BINARYISH.has(node.type) || node.type === "SequenceExpression"
        ? { kind: "break" }
        : { kind: "glue" };
    }

    case "VariableDeclarator": {
      return assignedEdge({
        isValue: parent.init === node,
        node,
        sourceCode,
        target: parent.id as Rule.Node,
      });
    }
  }

  return LISTS.has(parent.type) || isBreakingTsParent(parent.type)
    ? { kind: "break" }
    : { kind: "glue" };
}

/**
 * Reads what Prettier can do between a node and the function it's in: a
 * parameter may go on a line of its own, and an expression body after its
 * `=>`, a template's included.
 *
 * @returns what Prettier can do there.
 */
function functionEdge({
  node,
  parent,
}: {
  /** A parameter, a body or a type. */
  node: Rule.Node;

  /** The function. */
  parent: Rule.Node;
}): Edge {
  const { body, params } = parent as {
    body?: unknown;
    params: unknown[];
  };

  if (params.includes(node)) {
    return { kind: "break" };
  }

  return body === node && node.type !== "BlockStatement"
    ? { kind: "break" }
    : { kind: "glue" };
}

/**
 * Reads the text that moves with a piece, from where it starts to the
 * piece's end, token by token.
 *
 * - A line comment keeps what's before it on its own line, so the text
 *   starts after the last one.
 *
 * @returns the text's start, width and lines.
 */
function glueOf({
  end,
  sourceCode,
  start,
}: {
  /** Where the piece ends. */
  end: number;

  /** The file's source code. */
  sourceCode: SourceCode;

  /** Where the text starts, a token's start. */
  start: number;
}): Glue {
  let from = start;
  let isFixed = false;
  let previous: AST.Token | undefined;
  let text = "";

  for (
    let token = sourceCode.getTokenByRangeStart(start, {
      includeComments: true,
    });
    token !== null && sourceCode.getRange(token)[0] < end;
    token = sourceCode.getTokenAfter(token, { includeComments: true })
  ) {
    const [tokenStart, tokenEnd] = sourceCode.getRange(token);

    if (token.type === "Line") {
      const next = sourceCode.getTokenAfter(token, { includeComments: true });

      // The piece itself follows any comment before its end.
      from = sourceCode.getRange(next as AST.Token)[0];
      isFixed = false;
      previous = undefined;
      text = "";
      continue;
    }

    if (isDroppedParen({ index: tokenStart, sourceCode })) {
      continue;
    }

    const own = sourceCode.text.slice(tokenStart, Math.min(tokenEnd, end));

    isFixed ||= own.includes("\n");

    text +=
      (previous !== undefined &&
      tokenStart > sourceCode.getRange(previous)[1] &&
      isGapKept({ previous, sourceCode, token })
        ? " "
        : "") + own;

    previous = token as AST.Token;
  }

  return {
    isFixed,
    isJoined:
      sourceCode.getLocFromIndex(from).line !==
      sourceCode.getLocFromIndex(end).line,
    start: from,
    width: Array.from(text).length,
  };
}

/**
 * Reads a line's indent, its leading spaces and tabs, a tab counted as one.
 *
 * @returns the indent, in columns.
 */
function indentAt({
  index,
  sourceCode,
}: {
  /** An index on the line. */
  index: number;

  /** The file's source code. */
  sourceCode: SourceCode;
}): number {
  const { line } = sourceCode.getLocFromIndex(index);

  return (
    textStart({ line, sourceCode }) -
    sourceCode.getIndexFromLoc({ column: 0, line })
  );
}

/**
 * Reads the indent Prettier gives a statement or a class member, or at most
 * the one it has: Prettier adds a level for each line on the way to it.
 *
 * - On formatted code that's the indent it has, and on unformatted code no
 *   more than Prettier's, however deep the line is indented.
 *
 * - A statement that shares a line with another starts its own, a level
 *   deeper for each block it's in on that line.
 *
 * @returns the indent, in columns.
 */
function indentOf({ node, sourceCode }: Reading): number {
  let outer: Rule.Node | undefined = (node as Parented).parent;

  while (
    outer.type !== "Program" &&
    edgeOf({ node: outer, sourceCode }).kind !== "statement"
  ) {
    outer = outer.parent;
  }

  if (outer.type === "Program") {
    return 0;
  }

  const start = statementStart({ node, sourceCode });
  const outerIndent = indentOf({ node: outer, sourceCode });

  if (!opensLine({ index: start, sourceCode })) {
    return outerIndent + INDENT * levelsBetween({ node, outer });
  }

  return Math.min(
    indentAt({ index: start, sourceCode }),
    outerIndent +
      INDENT *
        levelsOnPath({
          from: node,
          sourceCode,
          start,
          top: outer,
        })
  );
}

/**
 * Reads whether a node is a body, a branch or a label's statement of a
 * statement that has one.
 *
 * @returns `true` when it's the body.
 */
function isBodyOf({
  node,
  parent,
}: {
  /** The child. */
  node: Rule.Node;

  /** The statement. */
  parent: Rule.Node;
}): boolean {
  const { alternate, body, consequent } = parent as {
    alternate?: unknown;
    body?: unknown;
    consequent?: unknown;
  };

  return body === node || consequent === node || alternate === node;
}

/**
 * Reads whether a TypeScript parent can move its child to a line of its own:
 * a type assertion's `<T>(…)`, which Prettier breaks after its `(`.
 *
 * @param type - the parent's type.
 * @returns `true` when it can.
 */
function isBreakingTsParent(type: string): boolean {
  return type === "TSTypeAssertion";
}

/**
 * Reads whether a token is an opening parenthesis the glue leaves out, such
 * as `(a)!`'s, which Prettier drops where it isn't needed: any but a
 * function's parameter list, a call's arguments or a statement's head.
 *
 * - Dropping one Prettier keeps only measures the regex nearer, never past
 *   where Prettier leaves it.
 *
 * @returns `true` when it's such a parenthesis.
 */
function isDroppedParen({
  index,
  sourceCode,
}: {
  /** The token's start. */
  index: number;

  /** The file's source code. */
  sourceCode: SourceCode;
}): boolean {
  if (sourceCode.text[index] !== "(") {
    return false;
  }

  const holder = sourceCode.getNodeByRangeIndex(index) as null | Rule.Node;

  return (
    holder !== null &&
    !FUNCTIONS.has(holder.type) &&
    !KEPT_PARENS.has(holder.type)
  );
}

/**
 * Reads whether a node is the first declarator of a declaration with more,
 * which Prettier indents with the rest, in a loop's head too.
 *
 * @param node - the node.
 * @returns `true` when it is.
 */
function isFirstOfDeclarators(node: Rule.Node): boolean {
  if (node.type !== "VariableDeclarator") {
    return false;
  }

  const declaration = node.parent as {
    declarations: unknown[];
  } & Parented;

  return (
    declaration.declarations.length > 1 && declaration.declarations[0] === node
  );
}

/**
 * Reads whether a node is the first operand of a binary or a sequence, which
 * starts it, rather than one Prettier can break before.
 *
 * @returns `true` for the first operand.
 */
function isFirstOperand({
  node,
  parent,
}: {
  /** The operand. */
  node: Rule.Node;

  /** The binary or the sequence. */
  parent: Rule.Node;
}): boolean {
  return parent.type === "SequenceExpression"
    ? parent.expressions[0] === node
    : (parent as { left: unknown }).left === node;
}

/**
 * Reads whether Prettier keeps a space between two tokens a gap separates:
 * not after a template's `${` or before its `}`, nor after `!`, `~`, a unary
 * `-` or `+`, a spread's `...`, an opening bracket or a `.`, nor before a
 * closing bracket, a `.`, a key's or a type annotation's `:`, or the `(` of
 * a call's or an `import`'s arguments, past any parenthesis closing the
 * callee, or after a type parameter list.
 *
 * @returns `true` when it keeps one.
 */
function isGapKept({
  previous,
  sourceCode,
  token,
}: {
  /** The token before the gap. */
  previous: AST.Token;

  /** The file's source code. */
  sourceCode: SourceCode;

  /** The token after it, a comment included. */
  token: AST.Token | NonNullable<ReturnType<SourceCode["getTokenAfter"]>>;
}): boolean {
  if (previous.type === "Template") {
    return !previous.value.endsWith("${");
  }

  if (token.type === "Template") {
    return !token.value.startsWith("}");
  }

  if (
    TIGHT_AFTER.has(previous.value) ||
    (SIGNS.has(previous.value) &&
      sourceCode.getNodeByRangeIndex(sourceCode.getRange(previous)[0])?.type ===
        "UnaryExpression")
  ) {
    return false;
  }

  if (token.type !== "Punctuator" || TIGHT_BEFORE.has(token.value)) {
    return token.type !== "Punctuator";
  }

  const holder = sourceCode.getNodeByRangeIndex(
    sourceCode.getRange(token)[0]
  ) as null | Rule.Node;

  if (token.value === ":") {
    return !TIGHT_COLONS.has(String(holder?.type));
  }

  return !(
    token.value === "(" &&
    (isTypeParameterEnd({ sourceCode, token: previous }) ||
      (holder?.type === "ImportExpression" && previous.value === "import") ||
      ((holder?.type === "CallExpression" ||
        holder?.type === "NewExpression") &&
        sourceCode.getTokenAfter(
          (holder as { typeArguments?: Rule.Node }).typeArguments ??
            holder.callee,
          { filter: ({ value }) => value !== ")" }
        ) === token))
  );
}

/**
 * Reads whether an opening parenthesis groups what follows, rather than
 * opening a call's arguments or a statement's head: what's before it, if
 * anything, is an operator or a keyword that doesn't own one, such as
 * `return`.
 *
 * @returns `true` when it groups.
 */
function isGroupingParen({
  sourceCode,
  token,
}: {
  /** The file's source code. */
  sourceCode: SourceCode;

  /** The parenthesis. */
  token: AST.Token;
}): boolean {
  const before = sourceCode.getTokenBefore(token);

  if (before === null) {
    return true;
  }

  if (before.type === "Keyword") {
    return !HEAD_KEYWORDS.has(before.value);
  }

  // A type argument list's `>` ends a callee too, as in `f<T>(`.
  return (
    before.type === "Punctuator" &&
    !CALLEE_ENDS.has(before.value) &&
    !isTypeParameterEnd({ sourceCode, token: before })
  );
}

/**
 * Reads whether a statement's body starts a line of its own: a body that's
 * not a block, but not an `else if`, which Prettier keeps after `else`.
 *
 * @returns `true` when it does.
 */
function isStatementBody({
  node,
  parent,
}: {
  /** The body. */
  node: Rule.Node;

  /** The statement. */
  parent: Rule.Node;
}): boolean {
  return (
    node.type !== "BlockStatement" &&
    !(
      parent.type === "IfStatement" &&
      parent.alternate === node &&
      node.type === "IfStatement"
    )
  );
}

/**
 * Reads whether a token is the `>` that ends a type argument or parameter
 * list, as in `f<T>(` or `<T,>(`, rather than a comparison.
 *
 * @returns `true` when it is.
 */
function isTypeParameterEnd({
  sourceCode,
  token,
}: {
  /** The file's source code. */
  sourceCode: SourceCode;

  /** The token. */
  token: AST.Token;
}): boolean {
  return (
    token.value === ">" &&
    String(
      (
        sourceCode.getNodeByRangeIndex(
          sourceCode.getRange(token)[0]
        ) as null | Rule.Node
      )?.type
    ).startsWith("TSTypeParameter")
  );
}

/**
 * Reads whether Prettier keeps a property's value beside its key: a template,
 * or a short key's value that isn't a binary, a sequence or a ternary whose
 * test is a binary, as Prettier 3.10.1's assignment layouts do.
 *
 * @returns `true` when it does.
 */
function keepsBesideKey({
  property,
  sourceCode,
}: {
  /** The property. */
  property: Extract<Rule.Node, { type: "Property" }>;

  /** The file's source code. */
  sourceCode: SourceCode;
}): boolean {
  const { key, value } = property;

  if (TEMPLATES.has(value.type)) {
    return true;
  }

  // A method, an accessor or a shorthand, such as `{ a = 1 }`, has no colon.
  if (property.kind !== "init" || property.method || property.shorthand) {
    return true;
  }

  // The key as printed, with a computed key's brackets or a string's quotes.
  const [colon] = sourceCode.getTokensAfter(key, {
    count: 1,
    filter: (token) => token.value === ":",
  }) as [AST.Token];
  const keyText = sourceCode.text
    .slice(sourceCode.getRange(property)[0], sourceCode.getRange(colon)[0])
    .trimEnd();

  return (
    !BINARYISH.has(value.type) &&
    value.type !== "SequenceExpression" &&
    !(
      value.type === "ConditionalExpression" && BINARYISH.has(value.test.type)
    ) &&
    Array.from(keyText).length < SHORT_KEY_WIDTH
  );
}

/**
 * Counts the levels Prettier indents a statement past the one it's in when
 * both share a line: a level per block or class body, two per `case`, and one
 * for a body that isn't a block.
 *
 * @returns the levels.
 */
function levelsBetween({
  node,
  outer,
}: {
  /** The statement. */
  node: Rule.Node;

  /** The statement it's in. */
  outer: Rule.Node;
}): number {
  const parent = (node as Parented).parent;
  let levels = BODIED.has(parent.type) ? 1 : 0;

  for (let current = parent; ; current = (current as Parented).parent) {
    if (BLOCKS.has(current.type)) {
      levels += 1;
    } else if (current.type === "SwitchCase") {
      levels += 2;
    }

    if (current === outer) {
      return levels;
    }
  }
}

/**
 * Counts the levels a node's line can be indented past a node above it: one
 * for each node on the way that starts a line of its own after the one the
 * node above starts on, and one for each line a member chain breaks before
 * its `.` there.
 *
 * - That's never fewer than Prettier's levels on formatted code, so the
 *   indent the line has counts there, and no more than the levels the source
 *   breaks at, so a line indented deeper than Prettier would counts no
 *   deeper.
 *
 * - A binary's later operand shares its binary's indent where Prettier
 *   doesn't indent the operands, such as in an assignment, so it isn't
 *   counted.
 *
 * @returns the count.
 */
function levelsOnPath({
  from,
  sourceCode,
  start,
  top,
}: {
  /** The lowest node on the path. */
  from: Rule.Node;

  /** The file's source code. */
  sourceCode: SourceCode;

  /** Where the lowest node's text starts, which may be before the node. */
  start: number;

  /** The node above, whose line isn't counted. */
  top: Rule.Node;
}): number {
  const topLine = sourceCode.getLocFromIndex(
    statementStart({ node: top, sourceCode })
  ).line;
  const path = new Set<Rule.Node>();
  const starts = new Set<number>();

  for (
    let current = from;
    current !== top;
    current = (current as Parented).parent
  ) {
    const edge = edgeOf({ node: current, sourceCode });
    let at = start;

    if (current !== from) {
      at =
        "start" in edge
          ? edge.start
          : withParentheses({ node: current, sourceCode });

      // A parenthesis Prettier keeps at a line's end leaves the node below it.
      if (
        sourceCode.getLocFromIndex(at).line === topLine ||
        !opensLine({ index: at, sourceCode })
      ) {
        at = sourceCode.getRange(current)[0];
      }
    }

    path.add(current);

    const isOwnLine =
      sourceCode.getLocFromIndex(at).line > topLine &&
      opensLine({ index: at, sourceCode });

    if (isOwnLine && !sharesIndent(current)) {
      starts.add(at);
    }

    /*
     * Prettier indents what's below a node's first line a level more for two
     * nodes, each counted as a negative index, which no line starts at.
     *
     * - A ternary's branch on a line of its own, which is aligned past its
     *   `? ` or `: `.
     *
     * - The first of several declarators, which Prettier indents with the
     *   rest.
     */
    if (
      sourceCode.getLocFromIndex(start).line >
        sourceCode.getLocFromIndex(at).line &&
      ((isOwnLine &&
        current !== from &&
        (current as Parented).parent.type === "ConditionalExpression" &&
        current.type !== "ConditionalExpression" &&
        (current as { parent: { test: unknown } } & Parented).parent.test !==
          current) ||
        (!isOwnLine && isFirstOfDeclarators(current)))
    ) {
      starts.add(-at - 1);
    }
  }

  for (
    let line = topLine + 1;
    line <= sourceCode.getLocFromIndex(start).line;
    line += 1
  ) {
    const index = textStart({ line, sourceCode });
    const holder = sourceCode.getNodeByRangeIndex(index) as null | Rule.Node;

    if (
      (sourceCode.text.startsWith(".", index) ||
        sourceCode.text.startsWith("?.", index)) &&
      holder?.type === "MemberExpression" &&
      (path.has(holder) || path.has((holder as Parented).parent))
    ) {
      starts.add(index);
    }
  }

  return starts.size;
}

/**
 * Reads whether only whitespace is before an index on its line.
 *
 * @returns `true` when the index starts its line's text.
 */
function opensLine({
  index,
  sourceCode,
}: {
  /** The index. */
  index: number;

  /** The file's source code. */
  sourceCode: SourceCode;
}): boolean {
  const { line } = sourceCode.getLocFromIndex(index);

  return textStart({ line, sourceCode }) >= index;
}

/**
 * Reads whether a binary's or a sequence's later operand shares its first
 * operand's indent, as Prettier 3.10.1 prints them.
 *
 * - A sequence's later items share it, except in a statement of its own.
 *
 * - A chain of one operator, such as `a + b + c`, is one list, held by what
 *   holds its top: its later operands share the indent in an assignment, a
 *   key's value, a `return`, an arrow's body, a ternary's branch, a
 *   statement's test or JSX's `{…}`, and inside the parentheses Prettier adds
 *   around a unary's operand, a member's object or a call's callee.
 *
 * @param node - the operand.
 * @returns `true` when it shares the indent.
 */
function sharesIndent(node: Rule.Node): boolean {
  const binary = (node as Parented).parent;

  if (binary.type === "SequenceExpression") {
    return (
      binary.expressions[0] !== node &&
      binary.parent.type !== "ExpressionStatement"
    );
  }

  if (!BINARYISH.has(binary.type) || isFirstOperand({ node, parent: binary })) {
    return false;
  }

  let top = binary as { operator: string } & Parented;

  while (
    BINARYISH.has(top.parent.type) &&
    (top.parent as { left: unknown }).left === top &&
    (top.parent as { operator: string }).operator === top.operator
  ) {
    top = top.parent as { operator: string } & Parented;
  }

  const holder = top.parent;

  return (
    FLAT_BINARY_PARENTS.has(holder.type) ||
    holder.type === "UnaryExpression" ||
    (holder.type === "ArrowFunctionExpression" && holder.body === top) ||
    (holder.type === "CallExpression" && holder.callee === top) ||
    (holder.type === "ConditionalExpression" && holder.test !== top) ||
    (holder.type === "MemberExpression" &&
      holder.object === top &&
      !holder.computed)
  );
}

/**
 * Finds the node Prettier starts a line with, a statement or a class member,
 * that a node is in, or is.
 *
 * @returns the statement.
 */
function statementOf({ node, sourceCode }: Reading): Rule.Node {
  let current = node;

  while (edgeOf({ node: current, sourceCode }).kind !== "statement") {
    current = (current as Parented).parent;
  }

  return current;
}

/**
 * Finds where a statement's text starts, after any decorator, which Prettier
 * keeps on a line of its own.
 *
 * @returns the index of its first token after its decorators.
 */
function statementStart({ node, sourceCode }: Reading): number {
  const { decorators = [] } = node as { decorators?: Rule.Node[] };
  const lastDecorator = decorators.at(-1);

  if (lastDecorator === undefined) {
    return sourceCode.getRange(node)[0];
  }

  // A decorator is always followed by what it decorates.
  const [after] = sourceCode.getTokensAfter(lastDecorator, {
    count: 1,
  }) as [AST.Token];

  return sourceCode.getRange(after)[0];
}

/**
 * Finds the outermost template a node is inside a substitution of, since
 * Prettier never breaks inside a template's `${…}`, so the node moves with
 * it: with `String.raw` too, when it's a tagged template.
 *
 * @returns the template or its tagged template, or `undefined` when the node
 *   isn't in one before its statement.
 */
function templateAround({ node, sourceCode }: Reading): Rule.Node | undefined {
  let found: Rule.Node | undefined;

  for (
    let current = node;
    edgeOf({ node: current, sourceCode }).kind !== "statement";
    current = (current as Parented).parent
  ) {
    const { parent } = current as Parented;

    if (parent.type === "TemplateLiteral") {
      const { parent: holder } = parent as Parented;

      found =
        holder.type === "TaggedTemplateExpression" && holder.quasi === parent
          ? holder
          : parent;
    }
  }

  return found;
}

/**
 * Finds where a line's text starts, after its leading spaces and tabs.
 *
 * @returns the index of the line's first other character.
 */
function textStart({
  line,
  sourceCode,
}: {
  /** The line, counted from 1. */
  line: number;

  /** The file's source code. */
  sourceCode: SourceCode;
}): number {
  LEADING_BLANKS.lastIndex = sourceCode.getIndexFromLoc({ column: 0, line });
  LEADING_BLANKS.test(sourceCode.text);

  return LEADING_BLANKS.lastIndex;
}

/**
 * Measures the widest line a node reaches, up to its end, in code points, so
 * an astral character counts once and a tab counts as one.
 *
 * @returns the column the node ends at, on its widest line.
 */
function widthOf({
  node,
  sourceCode,
}: {
  /** The literal, or a template's piece. */
  node: Node;

  /** The file's source code. */
  sourceCode: SourceCode;
}): number {
  const { end, start } = sourceCode.getLoc(node);
  const lines = sourceCode.lines.slice(start.line - 1, end.line);

  return Math.max(
    ...lines.map(
      (text, index) =>
        Array.from(
          index === lines.length - 1 ? text.slice(0, end.column) : text
        ).length
    )
  );
}

/**
 * Moves an index back over the block comments and dropped parentheses before
 * it on its line, which Prettier keeps with what follows, such as
 * `/* why *\/ /re/` or a JSDoc type cast.
 *
 * @returns the index the text starts at.
 */
function withLeadingComments({
  index,
  sourceCode,
}: {
  /** Where the text starts now, a token's start. */
  index: number;

  /** The file's source code. */
  sourceCode: SourceCode;
}): number {
  const { line } = sourceCode.getLocFromIndex(index);
  let start = index;

  for (
    let token = sourceCode.getTokenBefore(
      sourceCode.getTokenByRangeStart(index, {
        includeComments: true,
      }) as AST.Token,
      { includeComments: true }
    );
    token !== null &&
    sourceCode.getLoc(token).start.line === line &&
    (token.type === "Block" ||
      isDroppedParen({ index: sourceCode.getRange(token)[0], sourceCode }));
    token = sourceCode.getTokenBefore(token, { includeComments: true })
  ) {
    if (token.type === "Block") {
      start = sourceCode.getRange(token)[0];
    }
  }

  return start;
}

/**
 * Finds where a node starts with the parentheses around it that aren't a
 * call's or a statement's own, which Prettier writes on its first line.
 *
 * @returns the index of its first opening parenthesis, or its own start.
 */
function withParentheses({ node, sourceCode }: Reading): number {
  let start = sourceCode.getRange(node)[0];

  for (
    let token = sourceCode.getTokenBefore(node);
    token?.value === "(" && isGroupingParen({ sourceCode, token });
    token = sourceCode.getTokenBefore(token)
  ) {
    start = sourceCode.getRange(token)[0];
  }

  return start;
}
