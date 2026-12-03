import type { Rule, SourceCode } from "eslint";

import { type AST, RegExpParser } from "@eslint-community/regexpp";

import { type KitRule, ruleDocsUrl } from "./kit-rule.ts";

/**
 * The options a repo leaves out, which ESLint merges into its own: `max` is
 * the kit's 80-column limit, Prettier's `printWidth`.
 */
const DEFAULT_OPTIONS: Options = { max: 80 };

/**
 * The indent Prettier gives an expression it moves to a line of its own, two
 * spaces, its default `tabWidth`.
 */
const CONTINUATION_INDENT = 2;

/**
 * The code before a unit on its line, up to the last point Prettier can break
 * at: after `=`, `+`, `&&`, `||`, `??`, `?`, an opening `(`, `[` or `{`, a
 * comma or a semicolon; an arrow's `=>` breaks at its `=`.
 *
 * - Not after a template's `${`, whose inside Prettier never breaks, nor
 *   after a short key's `:` or a type assertion's `>`, which it keeps with
 *   what follows.
 *
 * - What's between that point and the unit, such as `return `, moves with it.
 */
const UP_TO_BREAK = /^.*(?:[&(+,;=?[|]|(?<!\$)\{)/su;

/** An identifier's last character, which a fix's `new` can't follow. */
const IDENTIFIER_END = /[\p{ID_Continue}$\u200C\u200D]$/u;

/**
 * A camelCase name ending in `Pattern`, such as `pathPattern`,
 * `argsIgnorePattern` or `ignoreURLPattern`, which ESLint and its plugins
 * give an option holding regex text; a bare `pattern` is left out, since it
 * often holds a glob.
 */
const PATTERN_KEY = /.Pattern$/u;

/** Parses a pattern's text, at regexpp's latest ECMAScript version. */
const PARSER = new RegExpParser();

/**
 * A character `String.raw` in the file can't hold unchanged, or that the fix
 * shouldn't write into it.
 *
 * - A backtick or `${` would end the template or open a substitution.
 *
 * - A control character, CR and LF among them, U+2028 or U+2029 would be
 *   written raw, and a template's raw text turns CR and CRLF into LF.
 */
const UNSAFE_IN_RAW = /[`\p{Cc}\u2028\u2029]|\$\{/u;

/**
 * The wrappers that pass a value on unchanged: TypeScript's `as`, `!` and
 * more, and an optional chain, such as `PIECES?.join("|")`'s.
 */
const WRAPPERS: ReadonlySet<string | undefined> = new Set([
  "ChainExpression",
  "TSAsExpression",
  "TSNonNullExpression",
  "TSSatisfiesExpression",
  "TSTypeAssertion",
]);

/**
 * A class's fields, plain or `accessor`, which Prettier lays out as it does a
 * declarator, never breaking after the `=` before a template.
 */
const FIELDS: ReadonlySet<string | undefined> = new Set([
  "AccessorProperty",
  "PropertyDefinition",
]);

/** Statements whose body runs again and again. */
const LOOPS: ReadonlySet<string> = new Set([
  "DoWhileStatement",
  "ForInStatement",
  "ForOfStatement",
  "ForStatement",
  "WhileStatement",
]);

/**
 * The variable scopes whose code runs once: the file's, a module's and a
 * class's `static` block, but not a function's or a field initializer's.
 */
const RUN_ONCE_SCOPES: ReadonlySet<string> = new Set([
  "class-static-block",
  "global",
  "module",
]);

/** A pattern's outermost alternation, cut into the text around it. */
type Alternation = {
  /** Each alternative's text, in order, empty ones included. */
  alternatives: string[];

  /** The text before the first alternative, such as `^\s*(?:`. */
  prefix: string;

  /** The text after the last alternative, such as `)` or `)+`. */
  suffix: string;
};

/**
 * An object's property or a class's field, keyed by a name; an `accessor`
 * field, which `@types/estree` doesn't name, has the same shape.
 */
type Keyed = Extract<Rule.Node, { type: "Property" | "PropertyDefinition" }>;

/**
 * Any AST node ESLint hands back, named through `SourceCode` so the plugin
 * needs no `@types/estree` of its own.
 */
type Node = Parameters<SourceCode["getScope"]>[0];

/** The rule's options. */
type Options = {
  /** The last column a regex may end at, `80` by default. */
  max: number;
};

/** A call that builds a regex, with or without `new`. */
type RegExpCall = Extract<
  Rule.Node,
  { type: "CallExpression" | "NewExpression" }
>;

/** A piece's place in a `RegExp` call's first argument. */
type RegExpCallUse = {
  /** The call that builds the regex. */
  call: RegExpCall;

  /** Whether the piece is that whole argument, not a part of it. */
  isWholeArgument: boolean;
};

/**
 * Where a piece is used as regex text: inside a global `RegExp` call's first
 * argument, only through a name or a key, or not at all.
 */
type RegexUse = "named" | RegExpCallUse | undefined;

/** A scope, as ESLint's scope manager hands it back. */
type Scope = ReturnType<SourceCode["getScope"]>;

/** A pattern cut at its outermost alternation, with what its fix writes. */
type Split = {
  /** The pattern's flags, written only for a regex literal. */
  flags: string;

  /** Whether the fix wraps it in a `new RegExp(…)` of its own. */
  isRegexLiteral: boolean;
} & Alternation;

/** A variable, as ESLint's scope manager hands it back. */
type Variable = Scope["variables"][number];

/** A literal that holds a whole pattern, and what the fix needs from it. */
type WholeSource = {
  /** The pattern's flags, or `undefined` when they aren't a literal. */
  flags: string | undefined;

  /** Whether the fix wraps it in a `new RegExp(…)` of its own. */
  isRegexLiteral: boolean;

  /** The pattern's text, as the regex engine reads it. */
  pattern: string;
};

/**
 * Finds the declarator, class field or property a template is the whole value
 * of, which Prettier never breaks after its `=` or `:`, as its assignment
 * layout in Prettier 3.10.1 does for a template.
 *
 * @param unit - what Prettier moves with a piece.
 * @returns the declarator, field or property, or `undefined` when the unit
 *   isn't a template or isn't such a value.
 */
function assignmentHolding(unit: Rule.Node): Rule.Node | undefined {
  if (
    unit.type !== "TemplateLiteral" &&
    unit.type !== "TaggedTemplateExpression"
  ) {
    return undefined;
  }

  const { parent } = unit;

  // A declarator's name is never a template, but a computed key can be.
  if (parent.type === "VariableDeclarator") {
    return parent;
  }

  /*
   * An `accessor` field has a property's `value`.
   *
   * - An assignment's value isn't read, since its target isn't a `const`.
   */
  return (parent.type === "Property" || FIELDS.has(parent.type)) &&
    (parent as Keyed).value === unit
    ? parent
    : undefined;
}

/**
 * Builds the expression a split pattern becomes: its alternatives as
 * `String.raw` pieces, one per line, joined with `|`, with the prefix and
 * suffix concatenated around them, laid out as Prettier lays out a source
 * that opens its line; Prettier settles any other.
 *
 * @returns the expression's text, its first line unindented.
 */
function buildExpression({
  alternation: { alternatives, prefix, suffix },
  indent,
  lineBreak,
}: {
  /** The pattern, cut at its outermost alternation. */
  alternation: Alternation;

  /** The indent of the line the expression starts on. */
  indent: string;

  /** The file's own line break. */
  lineBreak: string;
}): string {
  const isConcatenated = prefix !== "" || suffix !== "";
  const arrayIndent = isConcatenated ? `${indent}  ` : indent;
  const array = [
    "[",
    ...alternatives.map((text) => `${arrayIndent}  ${rawPiece(text)},`),
    `${arrayIndent}].join("|")`,
  ].join(lineBreak);

  return [
    ...(prefix === "" ? [] : [rawPiece(prefix)]),
    array,
    ...(suffix === "" ? [] : [rawPiece(suffix)]),
  ].join(` +${lineBreak}${indent}  `);
}

/**
 * Builds the text a fixed source becomes: the split expression, wrapped in a
 * `new RegExp(…)` with its flags when it was a regex literal.
 *
 * @returns the replacement's text, its first line unindented.
 */
function buildReplacement({
  indent,
  lineBreak,
  split,
}: {
  /** The indent of the line the replacement starts on. */
  indent: string;

  /** The file's own line break. */
  lineBreak: string;

  /** The pattern, cut at its outermost alternation, with its source's kind. */
  split: Split;
}): string {
  const { flags, isRegexLiteral } = split;

  if (!isRegexLiteral) {
    return buildExpression({ alternation: split, indent, lineBreak });
  }

  const argumentIndent = `${indent}  `;
  const pattern = buildExpression({
    alternation: split,
    indent: argumentIndent,
    lineBreak,
  });
  const lines = [
    "new RegExp(",
    `${argumentIndent}${pattern}${flags === "" ? "" : ","}`,
    ...(flags === "" ? [] : [`${argumentIndent}${JSON.stringify(flags)}`]),
    `${indent})`,
  ];

  return lines.join(lineBreak);
}

/**
 * Finds where a piece of text is used as regex text, looking up only through
 * what assembles a pattern's text: a `+`, a conditional's branch, a `??` or
 * `||`, a template's substitution, `String.raw`, and an array whose
 * `.join(…)` is called.
 *
 * - A `const` in the file is followed to each place its name is read, so a
 *   named piece is regex text when any use of it is.
 *
 * - A camelCase key ending in `Pattern`, such as `pathPattern`, holds regex
 *   text, as ESLint's own options name it: a string, an array of them, or
 *   perfectionist's `{ pattern, flags }`, alone or in such an array.
 *
 * @returns the global `RegExp` call whose first argument holds it, with
 *   whether it's that whole argument; `"named"` when it's regex text only
 *   through a name or a key; or `undefined` when it isn't regex text.
 */
function findRegexUse({
  isArray = false,
  node,
  seen = new Map(),
  shouldFollowNames = true,
  sourceCode,
}: {
  /** Whether the node is an array of pieces, which counts once joined. */
  isArray?: boolean;

  /** The literal, template or name to start from. */
  node: Rule.Node;

  /**
   * The names already followed, each with whether as an array of pieces or
   * as text, so a cycle of them ends.
   */
  seen?: Map<Variable, Set<boolean>>;

  /**
   * Whether to follow a `const` to where its name is read, which only a
   * report needs, not the fix's check for a `RegExp` call.
   */
  shouldFollowNames?: boolean;

  /** The file's source code. */
  sourceCode: SourceCode;
}): RegexUse {
  let child = node;

  // An array's piece is never the whole argument, even once joined.
  let isWholeArgument = !isArray;
  let isPieceArray = isArray;

  for (let parent = child.parent; ; parent = child.parent) {
    // Only a read of a name starts a walk, so a declarator is reached by its
    // value.
    if (parent?.type === "VariableDeclarator") {
      return shouldFollowNames
        ? namedUse({
            declarator: parent,
            isArray: isPieceArray,
            seen,
            sourceCode,
          })
        : undefined;
    }

    if (isPatternValue(child)) {
      return "named";
    }

    if (
      parent?.type === "ConditionalExpression" ||
      parent?.type === "LogicalExpression" ||
      WRAPPERS.has(parent?.type)
    ) {
      // Each of these types is a node's, so `parent` isn't `null` here.
      const passer = parent as Rule.Node;

      if (!passesValueOn({ child, parent: passer })) {
        return undefined;
      }

      child = passer;
      isWholeArgument = false;
      continue;
    }

    if (isPieceArray) {
      const join = joinCallOf(child);

      if (join !== undefined) {
        child = join;
        isPieceArray = false;
      } else if (
        parent?.type === "SpreadElement" &&
        parent.parent.type === "ArrayExpression"
      ) {
        // `[...PIECES, "b"]` holds the named array's pieces as its own.
        child = parent.parent;
      } else {
        return undefined;
      }

      continue;
    }

    switch (parent?.type) {
      case "ArrayExpression": {
        child = parent;
        isPieceArray = true;
        isWholeArgument = false;
        continue;
      }

      case "BinaryExpression": {
        if (parent.operator !== "+") {
          return undefined;
        }

        break;
      }

      case "CallExpression":
      case "NewExpression": {
        return parent.arguments[0] === child &&
          isRegExpCallee({ callee: parent.callee, sourceCode })
          ? { call: parent, isWholeArgument }
          : undefined;
      }

      case "Property": {
        // Perfectionist's `{ pattern, flags }` under a `*Pattern` key.
        return parent.value === child &&
          keyName(parent) === "pattern" &&
          isRegexOption(parent.parent)
          ? "named"
          : undefined;
      }

      case "TaggedTemplateExpression": {
        if (
          !isGlobalMember({
            member: parent.tag,
            path: "String.raw",
            sourceCode,
          })
        ) {
          return undefined;
        }

        // `String.raw` hands its template's text on unchanged.
        child = parent;
        continue;
      }

      case "TemplateLiteral": {
        break;
      }

      default: {
        return undefined;
      }
    }

    child = parent;
    isWholeArgument = false;
  }
}

/**
 * Reads a `RegExp` call's flags argument, when it's a literal or absent.
 *
 * @param call - the call that builds the regex.
 * @returns the flags, or `undefined` when they can't be read.
 */
function flagsOf(call: RegExpCall): string | undefined {
  const [, flags, ...rest] = call.arguments;

  if (rest.length > 0) {
    return undefined;
  }

  if (flags === undefined) {
    return "";
  }

  return flags.type === "Literal" && typeof flags.value === "string"
    ? flags.value
    : undefined;
}

/**
 * Reads whether a node is a global object's property, as written, such as
 * `String.raw`, with the object a reference to the global.
 *
 * @returns `true` for a non-computed member of the global object.
 */
function isGlobalMember({
  member,
  path,
  sourceCode,
}: {
  /** The node to read, such as a tag or a callee. */
  member: Node;

  /** The object and property, dotted, such as `String.raw`. */
  path: `${string}.${string}`;

  /** The file's source code. */
  sourceCode: SourceCode;
}): boolean {
  if (
    member.type !== "MemberExpression" ||
    member.computed ||
    member.object.type !== "Identifier" ||
    member.property.type !== "Identifier"
  ) {
    return false;
  }

  const { name } = member.object;

  return (
    `${name}.${member.property.name}` === path &&
    sourceCode.isGlobalReference(member.object)
  );
}

/**
 * Reads whether a node is the value of an object's property or a class's
 * field keyed by a name `PATTERN_KEY` matches.
 *
 * @param node - the node to read.
 * @returns `true` when its key names regex text.
 */
function isPatternValue(node: Rule.Node): boolean {
  const { parent } = node;

  if (parent?.type !== "Property" && !FIELDS.has(parent?.type)) {
    return false;
  }

  // An `accessor` field has a property's `key`, `computed` and `value`.
  const keyed = parent as Keyed;
  const name = keyName(keyed);

  return keyed.value === node && name !== undefined && PATTERN_KEY.test(name);
}

/**
 * Reads whether a node is an option holding regex text: a `*Pattern` key's
 * value, or an element of an array that is one.
 *
 * @param node - the node to read, such as a `{ pattern, flags }` object.
 * @returns `true` when the node is such an option.
 */
function isRegexOption(node: Rule.Node): boolean {
  const option = outsideWrappers(node);
  const { parent } = option;

  return (
    isPatternValue(option) ||
    (parent?.type === "ArrayExpression" &&
      isPatternValue(outsideWrappers(parent)))
  );
}

/**
 * Reads whether a call's callee is the global `RegExp`, by name or as
 * `globalThis.RegExp`.
 *
 * @returns `true` when the call builds a regex.
 */
function isRegExpCallee({
  callee,
  sourceCode,
}: {
  /** The call's callee. */
  callee: Node;

  /** The file's source code. */
  sourceCode: SourceCode;
}): boolean {
  if (callee.type === "Identifier") {
    return callee.name === "RegExp" && sourceCode.isGlobalReference(callee);
  }

  return isGlobalMember({
    member: callee,
    path: "globalThis.RegExp",
    sourceCode,
  });
}

/**
 * Reads whether a value binding in scope, such as a parameter or an import,
 * shadows a global's name, so a fix can't write the name there.
 *
 * - A type-only declaration, such as TypeScript's `interface RegExp`, binds
 *   no value, so it shadows nothing.
 *
 * @returns `true` when a scope up to the global one declares it as a value.
 */
function isShadowed({
  name,
  scope,
}: {
  /** The name to look up, such as `RegExp`. */
  name: string;

  /** The innermost scope the name is written in. */
  scope: Scope;
}): boolean {
  for (
    let current: null | Scope = scope;
    current !== null;
    current = current.upper
  ) {
    const variable = current.set.get(name);

    if (
      variable !== undefined &&
      variable.defs.length > 0 &&
      !("isValueVariable" in variable && variable.isValueVariable === false)
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Reads whether a piece is a `RegExp` call's whole first argument.
 *
 * @param use - where the piece is used as regex text.
 * @returns `true` when it's the call's whole first argument.
 */
function isWholeCallArgument(use: RegexUse): boolean {
  return typeof use === "object" && use.isWholeArgument;
}

/**
 * Finds the `.join(…)` call an array literal is the receiver of.
 *
 * @param array - the array literal.
 * @returns the call, or `undefined` when the array isn't joined.
 */
function joinCallOf(array: Rule.Node): Rule.Node | undefined {
  const member = array.parent;

  if (
    member?.type !== "MemberExpression" ||
    member.object !== array ||
    member.computed ||
    member.property.type !== "Identifier" ||
    member.property.name !== "join"
  ) {
    return undefined;
  }

  const call = member.parent;

  return call.type === "CallExpression" && call.callee === member
    ? call
    : undefined;
}

/**
 * Finds the property a string is the value of, which Prettier moves to a line
 * of its own, two columns past the property's, since Prettier 3.10.1 keeps a
 * string beside a key only when the key is under five columns wide, its
 * `tabWidth` plus three.
 *
 * - Only a `*Pattern` or `pattern` key's string is read as regex text, and
 *   both names are wider than that, so any such key counts.
 *
 * @param unit - what Prettier moves with a piece.
 * @returns the property, or `undefined` when the unit isn't a string, or
 *   isn't a property's value, such as a key.
 */
function keyHolding(unit: Rule.Node): Rule.Node | undefined {
  const { parent } = unit;

  return unit.type === "Literal" &&
    typeof unit.value === "string" &&
    parent?.type === "Property" &&
    parent.value === unit
    ? parent
    : undefined;
}

/**
 * Reads the name a property or a field is keyed by, written as a name or as a
 * string, computed or not.
 *
 * @param property - the property or field to read.
 * @returns the key's name, or `undefined` for a computed name or expression,
 *   a number or a private name.
 */
function keyName(property: Keyed): string | undefined {
  const { computed, key } = property;

  if (key.type === "Literal") {
    return typeof key.value === "string" ? key.value : undefined;
  }

  return !computed && key.type === "Identifier" ? key.name : undefined;
}

/**
 * Reads the text before a node on the line it starts on.
 *
 * @returns the text from the line's start to the node's.
 */
function lineBefore({
  node,
  sourceCode,
}: {
  /** The node whose line to read. */
  node: Node;

  /** The file's source code. */
  sourceCode: SourceCode;
}): string {
  const { line } = sourceCode.getLoc(node).start;

  return sourceCode.text.slice(
    sourceCode.getIndexFromLoc({ column: 0, line }),
    sourceCode.getRange(node)[0]
  );
}

/**
 * Finds where the text Prettier keeps on one line with a unit starts: its
 * mover's, after any decorator, which Prettier keeps on a line of its own.
 *
 * - A comment between the mover and the unit keeps them on lines of their
 *   own, so the unit starts it then.
 *
 * @returns the index the text starts at.
 */
function moverStart({
  mover,
  sourceCode,
  unit,
}: {
  /** The declarator, field or property the unit moves with, or the unit. */
  mover: Rule.Node;

  /** The file's source code. */
  sourceCode: SourceCode;

  /** What Prettier moves with a piece. */
  unit: Rule.Node;
}): number {
  const [unitStart] = sourceCode.getRange(unit);
  const { decorators = [] } = mover as { decorators?: Node[] };
  const lastDecorator = decorators.at(-1);
  const afterDecorators =
    lastDecorator === undefined
      ? sourceCode.getRange(mover)[0]
      : sourceCode.getRange(lastDecorator)[1];
  const gap = sourceCode.text.slice(afterDecorators, unitStart);
  const start = afterDecorators + gap.length - gap.trimStart().length;

  return sourceCode
    .getCommentsInside(mover)
    .some(
      (comment) =>
        sourceCode.getRange(comment)[0] >= start &&
        sourceCode.getRange(comment)[1] <= unitStart
    )
    ? unitStart
    : start;
}

/**
 * Reads whether a `const`'s value is used as regex text, by following each
 * place its name is read.
 *
 * - A `let` or `var` can be reassigned, and a destructured name holds only a
 *   part of the value, so neither is followed.
 *
 * @returns `"named"` when any read of the name is regex text, else
 *   `undefined`.
 */
function namedUse({
  declarator,
  isArray,
  seen,
  sourceCode,
}: {
  /** The declarator whose value the piece is, or holds. */
  declarator: Extract<Rule.Node, { type: "VariableDeclarator" }>;

  /** Whether the value is an array of pieces, which counts once joined. */
  isArray: boolean;

  /**
   * The names already followed, each with whether as an array of pieces or
   * as text, so a cycle of them ends.
   */
  seen: Map<Variable, Set<boolean>>;

  /** The file's source code. */
  sourceCode: SourceCode;
}): RegexUse {
  const declaration = declarator.parent as Extract<
    Rule.Node,
    { type: "VariableDeclaration" }
  >;

  if (declaration.kind !== "const" || declarator.id.type !== "Identifier") {
    return undefined;
  }

  const isRegexText = sourceCode
    .getDeclaredVariables(declarator)
    .some((variable) => {
      const modes = seen.get(variable) ?? new Set<boolean>();

      if (modes.has(isArray)) {
        return false;
      }

      seen.set(variable, modes.add(isArray));

      // A JSX name's parent is an element, which ends the walk at once.
      return variable.references.some(
        (reference) =>
          reference.isRead() &&
          findRegexUse({
            isArray,
            node: reference.identifier as Rule.Node,
            seen,
            sourceCode,
          }) !== undefined
      );
    });

  return isRegexText ? "named" : undefined;
}

/**
 * Finds a pattern's outermost alternation: the whole pattern's, or one
 * group's among its top-level elements, with the text around it.
 *
 * @returns the alternation, or `undefined` when there's none to split, more
 *   than one group holds one, or a group's is a small part of the pattern.
 */
function outermostAlternation({
  pattern,
  text,
}: {
  /** The parsed pattern. */
  pattern: AST.Pattern;

  /** The pattern's text, which the parsed offsets index. */
  text: string;
}): Alternation | undefined {
  if (pattern.alternatives.length > 1) {
    return {
      alternatives: pattern.alternatives.map(({ raw }) => raw),
      prefix: "",
      suffix: "",
    };
  }

  const [group, ...others] = pattern.alternatives
    .flatMap(({ elements }) => elements)
    .map((element) =>
      element.type === "Quantifier" ? element.element : element
    )
    .filter(
      (element): element is AST.CapturingGroup | AST.Group =>
        (element.type === "CapturingGroup" || element.type === "Group") &&
        element.alternatives.length > 1
    );

  if (group === undefined || others.length > 0) {
    return undefined;
  }

  // The last alternative ends right before the group's `)`.
  const alternatives = group.alternatives.map(({ raw }) => raw);
  const end = group.end - 1;
  const joined = alternatives.join("|");
  const prefix = text.slice(0, end - joined.length);
  const suffix = text.slice(end);

  /*
   * Split only an alternation that's most of the pattern's text, so a small
   * group, such as `(?<tag>argument|arg|param)` in a long pattern, doesn't
   * leave its long prefix or suffix on a line of its own.
   */
  if (joined.length <= prefix.length + suffix.length) {
    return undefined;
  }

  return { alternatives, prefix, suffix };
}

/**
 * Climbs out of the wrappers that pass a value on unchanged, such as
 * TypeScript's `as const` or `satisfies`.
 *
 * @param node - the node to start from.
 * @returns the outermost wrapper around the node, or the node itself.
 */
function outsideWrappers(node: Rule.Node): Rule.Node {
  const { parent } = node;

  return parent !== null && WRAPPERS.has(parent.type)
    ? outsideWrappers(parent)
    : node;
}

/**
 * Reads whether a conditional, a logical operator or a wrapper can pass a
 * child's value on as its own.
 *
 * @returns `false` for a conditional's test, or the left of `&&`.
 */
function passesValueOn({
  child,
  parent,
}: {
  /** The operand the walk came from. */
  child: Rule.Node;

  /** The conditional, logical operator or wrapper above it. */
  parent: Rule.Node;
}): boolean {
  if (parent.type === "ConditionalExpression") {
    return parent.test !== child;
  }

  // A long string on the left of `&&` is truthy, so never the value.
  return !(
    parent.type === "LogicalExpression" &&
    parent.operator === "&&" &&
    parent.left === child
  );
}

/**
 * Wraps a piece of a pattern's text in a `String.raw` template, which holds
 * it as written, backslashes included.
 *
 * @param text - the piece, free of anything `UNSAFE_IN_RAW` matches.
 * @returns the template's source text.
 */
function rawPiece(text: string): string {
  return `String.raw\`${text}\``;
}

/**
 * Measures how far a piece reaches once Prettier has wrapped the code before
 * it: on one line with the unit it moves with, a unit after a point Prettier
 * breaks at would move, with the code between, to a line of its own,
 * `CONTINUATION_INDENT` past the line's indent.
 *
 * - `pnpm lint:fix` and a pre-commit hook run ESLint before Prettier, so a
 *   short regex on a long line Prettier will wrap isn't reported, or split.
 *
 * - The unit is the smallest thing Prettier moves whole: a literal itself,
 *   or the template, or `String.raw` and its template, that a piece is in.
 *
 * - A unit with no such point before it on its line, such as one that opens
 *   the line or follows only `return `, is measured where it ends.
 *
 * - A template that's a whole assigned value moves only with its assignment,
 *   since Prettier never breaks after the `=` before one.
 *
 * - A string that's a property's value moves to a line of its own after the
 *   key's `:`, as `keyHolding` says.
 *
 * @returns how far it reaches, and where it ends now, its widest line's
 *   width.
 */
function reachOf({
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

  if (
    sourceCode.getLoc(unit).start.line !== sourceCode.getLoc(piece).end.line
  ) {
    return { reach: width, width };
  }

  const property = keyHolding(unit);
  const start = moverStart({
    mover: property ?? assignmentHolding(unit) ?? unit,
    sourceCode,
    unit,
  });
  const { text } = sourceCode;
  const before = text.slice(
    sourceCode.getIndexFromLoc({
      column: 0,
      line: sourceCode.getLocFromIndex(start).line,
    }),
    start
  );
  const indent = before.length - before.trimStart().length;

  // Prettier joins an assignment broken before its template back onto a line.
  const joined =
    text.slice(start, sourceCode.getRange(unit)[0]).replaceAll(/\s+/gu, " ") +
    text.slice(sourceCode.getRange(unit)[0], sourceCode.getRange(piece)[1]);
  const whole = Array.from(before + joined).length;

  if (property !== undefined) {
    // The key's own text moves with it, so only the string is measured.
    const own = sourceCode.text.slice(
      sourceCode.getRange(unit)[0],
      sourceCode.getRange(piece)[1]
    );
    const propertyIndent =
      indent +
      CONTINUATION_INDENT * unclosedBefore({ node: property, sourceCode });

    return {
      reach: Math.min(
        whole,
        propertyIndent + CONTINUATION_INDENT + Array.from(own).length
      ),
      width,
    };
  }

  const [upToBreak] = UP_TO_BREAK.exec(before) ?? [];

  if (upToBreak === undefined) {
    return { reach: whole, width };
  }

  const own = before.slice(upToBreak.length).trimStart() + joined;

  return {
    reach: Math.min(
      whole,
      indent + CONTINUATION_INDENT + Array.from(own).length
    ),
    width,
  };
}

/**
 * Cuts a whole pattern at its outermost alternation, when the fix can rewrite
 * it with its text and flags unchanged.
 *
 * @param source - the pattern's text and flags.
 * @returns the alternation with the source's flags and kind, or `undefined`
 *   when there's none to split, the flags aren't a literal, the text holds
 *   what `String.raw` can't, or regexpp can't parse it.
 */
function splitSource({
  flags,
  isRegexLiteral,
  pattern,
}: WholeSource): Split | undefined {
  if (
    flags === undefined ||
    UNSAFE_IN_RAW.test(pattern) ||
    !pattern.isWellFormed()
  ) {
    return undefined;
  }

  try {
    const alternation = outermostAlternation({
      pattern: PARSER.parsePattern(pattern, 0, pattern.length, {
        unicode: flags.includes("u"),
        unicodeSets: flags.includes("v"),
      }),
      text: pattern,
    });

    return alternation === undefined
      ? undefined
      : { ...alternation, flags, isRegexLiteral };
  } catch {
    return undefined;
  }
}

/**
 * Counts the brackets and braces left open before a node on its line, each of
 * which Prettier breaks after, so the node moves one indent further per each.
 *
 * - An opening `(` isn't counted, since Prettier hugs an object or array
 *   that's a call's last argument, such as `foo({`.
 *
 * @returns how many `[` and `{` before the node on its line stay open there.
 */
function unclosedBefore({
  node,
  sourceCode,
}: {
  /** The node whose line to read. */
  node: Node;

  /** The file's source code. */
  sourceCode: SourceCode;
}): number {
  const { line } = sourceCode.getLoc(node).start;
  let closed = 0;
  let unclosed = 0;

  for (
    let token = sourceCode.getTokenBefore(node);
    token !== null && token.loc.end.line === line;
    token = sourceCode.getTokenBefore(token)
  ) {
    if (token.value === "]" || token.value === "}") {
      closed += 1;
    } else if (token.value === "[" || token.value === "{") {
      if (closed > 0) {
        closed -= 1;
      } else {
        unclosed += 1;
      }
    }
  }

  return unclosed;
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
 * Reports a regex whose text runs past the column limit, where Prettier can't
 * wrap it, and splits a long alternation into one `String.raw` piece per line.
 *
 * - It reads a regex literal, and each string, template or `String.raw` piece
 *   of a global `RegExp` call's first argument, or of a `const` or a
 *   `*Pattern` key that holds regex text, without a fix for the last two.
 *
 * - The fix keeps `.source` and `.flags` as they were, since the pieces are
 *   the pattern's own text, joined back with the `|` they were cut at.
 */
export const MAX_REGEX_LENGTH: KitRule = {
  /**
   * Builds the rule's listeners for one linted file.
   *
   * @param context - the rule context for the file being linted.
   * @returns the listeners, keyed by the AST node they visit.
   */
  create(context) {
    const { sourceCode } = context;

    // ESLint merges `meta.defaultOptions` into the options a repo sets.
    const [{ max }] = context.options as [Options];

    /**
     * Reports a piece that reaches past `max`, with a fix when it holds a
     * whole pattern the fix can split.
     */
    function check({
      messageId = "long",
      piece,
      readSource,
      target,
    }: {
      /**
       * The message to report: `long` for a piece of a `RegExp` call, or
       * `longPiece` for one that's regex text only through a name or a key.
       */
      messageId?: "long" | "longPiece";

      /** The node measured and underlined. */
      piece: Node;

      /**
       * Reads the whole pattern the piece holds, when the fix may rewrite it,
       * only once the piece is reported, since it walks scopes; a piece with
       * no fix leaves it out.
       */
      readSource?: () => undefined | WholeSource;

      /** The node the fix replaces, which Prettier moves with the piece. */
      target: Rule.Node;
    }): void {
      const { reach, width } = reachOf({ piece, sourceCode, unit: target });

      if (reach <= max) {
        return;
      }

      // A piece Prettier would join onto a longer line ends past where it is.
      const column = Math.max(reach, width);

      const source = readSource?.();
      const split = source === undefined ? undefined : splitSource(source);

      context.report({
        data: {
          column: String(column),
          max: String(max),
        },
        fix:
          split === undefined
            ? null
            : (fixer): Rule.Fix => {
                const [start] = sourceCode.getRange(target);
                const replacement = buildReplacement({
                  indent: lineBefore({ node: target, sourceCode }).replace(
                    /\S.*$/u,
                    ""
                  ),
                  lineBreak: lineBreakAfter(start),
                  split,
                });

                // `return/a|b/` must become `return new RegExp(…)`.
                return fixer.replaceText(
                  target,
                  IDENTIFIER_END.test(
                    sourceCode.text.slice(Math.max(0, start - 2), start)
                  )
                    ? ` ${replacement}`
                    : replacement
                );
              },
        loc: sourceCode.getLoc(piece),
        messageId,
      });
    }

    /**
     * Reads whether a one-line literal plainly ends within `max`, by its
     * UTF-16 column, which counts no fewer columns than its code points, so
     * the measuring is skipped for it; Prettier joins a string or a regex
     * literal onto an earlier line only where it fits.
     *
     * @param piece - the literal.
     * @returns `true` when it can't be reported.
     */
    function endsWithin(piece: Node): boolean {
      const { end, start } = sourceCode.getLoc(piece);

      return start.line === end.line && end.column <= max;
    }

    /**
     * Reads whether a piece reaches past `max` once Prettier has wrapped it,
     * so the scope walks are skipped for one that doesn't.
     *
     * - A piece that ends within `max` may still reach past it, when Prettier
     *   joins its assignment, broken before a template, onto one line.
     *
     * @returns `true` when the piece may be reported.
     */
    function isPastMax({
      piece,
      target,
    }: {
      /** The literal, or a template's piece. */
      piece: Node;

      /** What Prettier moves with the piece. */
      target: Rule.Node;
    }): boolean {
      return reachOf({ piece, sourceCode, unit: target }).reach > max;
    }

    /**
     * Reads the line break that ends the line an index is on, or the one
     * before it on the file's last line, so a fix writes the one already
     * there.
     *
     * @param index - an index into the file's text.
     * @returns `\r\n` when the line ends with one, else `\n`.
     */
    function lineBreakAfter(index: number): string {
      const { text } = sourceCode;
      const after = text.indexOf("\n", index);
      const newline = after === -1 ? text.lastIndexOf("\n", index) : after;

      return text[newline - 1] === "\r" ? "\r\n" : "\n";
    }

    /**
     * Reads whether the fix may be written where a node sits: where code runs
     * once, and with none of the global names it writes shadowed there.
     *
     * - Inside a function, a class's field or a loop, the `new RegExp(…)` and
     *   its array would be built on every run, so the regex is better hoisted
     *   to a named constant, which is the author's to name.
     *
     * @returns `true` when the fix may be written.
     */
    function canWriteFix({
      names,
      node,
    }: {
      /** The names the fix writes, such as `RegExp` and `String`. */
      names: string[];

      /** The node the fix replaces. */
      node: Node;
    }): boolean {
      const scope = sourceCode.getScope(node);

      return (
        RUN_ONCE_SCOPES.has(scope.variableScope.type) &&
        !sourceCode.getAncestors(node).some(({ type }) => LOOPS.has(type)) &&
        names.every((name) => !isShadowed({ name, scope }))
      );
    }

    return {
      /** Checks a regex literal, or a string piece of a `RegExp` call. */
      Literal(node) {
        if ("regex" in node) {
          const { regex } = node;

          if (endsWithin(node)) {
            return;
          }

          check({
            piece: node,
            readSource: () =>
              isWholeCallArgument(
                findRegexUse({ node, shouldFollowNames: false, sourceCode })
              ) || !canWriteFix({ names: ["RegExp", "String"], node })
                ? undefined
                : {
                    flags: regex.flags,
                    isRegexLiteral: true,
                    pattern: regex.pattern,
                  },
            target: node,
          });

          return;
        }

        const { value } = node;

        if (
          typeof value !== "string" ||
          endsWithin(node) ||
          !isPastMax({ piece: node, target: node })
        ) {
          return;
        }

        const owner = findRegexUse({ node, sourceCode });

        if (owner === undefined) {
          return;
        }

        check({
          messageId: owner === "named" ? "longPiece" : "long",
          piece: node,
          readSource: () =>
            owner !== "named" &&
            owner.isWholeArgument &&
            canWriteFix({ names: ["String"], node })
              ? {
                  flags: flagsOf(owner.call),
                  isRegexLiteral: false,
                  pattern: value,
                }
              : undefined,
          target: node,
        });
      },

      /** Checks each piece of a template inside a `RegExp` call. */
      TemplateLiteral(template) {
        const { parent, quasis } = template;
        const isTagged = parent.type === "TaggedTemplateExpression";
        const target = isTagged ? parent : template;

        if (quasis.every((quasi) => !isPastMax({ piece: quasi, target }))) {
          return;
        }

        const owner = findRegexUse({ node: template, sourceCode });

        if (owner === undefined) {
          return;
        }

        for (const quasi of quasis) {
          /*
           * `String.raw` reads the raw text, whose cooked value is `undefined`
           * after an invalid escape such as `\u`; a plain template reads the
           * cooked one, always a string, since such an escape there is a
           * syntax error.
           */
          const pattern = isTagged
            ? quasi.value.raw
            : String(quasi.value.cooked);

          check({
            messageId: owner === "named" ? "longPiece" : "long",
            piece: quasi,
            readSource: () =>
              owner !== "named" &&
              owner.isWholeArgument &&
              quasis.length === 1 &&
              canWriteFix({ names: ["String"], node: quasi })
                ? { flags: flagsOf(owner.call), isRegexLiteral: false, pattern }
                : undefined,
            target,
          });
        }
      },
    };
  },
  meta: {
    defaultOptions: [DEFAULT_OPTIONS],
    docs: {
      description:
        "require a regex to end within the column limit, and split a long " +
        "alternation into `String.raw` pieces",
      recommended: true,
      url: ruleDocsUrl("max-regex-length"),
    },
    fixable: "code",

    // The rule reads JavaScript's AST, so ESLint refuses it on other languages.
    languages: ["js/js"],
    messages: {
      long:
        "This regex runs to column {{column}}, past {{max}}, where no " +
        "formatter can wrap it; build it from named `String.raw` pieces " +
        "in a `new RegExp(…)`.",
      longPiece:
        "This piece of a regex runs to column {{column}}, past {{max}}, " +
        "where no formatter can wrap it; split it into smaller named " +
        "`String.raw` pieces.",
    },
    schema: [
      {
        additionalProperties: false,
        properties: { max: { minimum: 1, type: "integer" } },
        type: "object",
      },
    ],
    type: "suggestion",
  },
};
