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

/** TypeScript's wrappers that pass a value on unchanged: `as`, `!` and more. */
const WRAPPERS: ReadonlySet<string | undefined> = new Set([
  "TSAsExpression",
  "TSNonNullExpression",
  "TSSatisfiesExpression",
  "TSTypeAssertion",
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

/** A scope, as ESLint's scope manager hands it back. */
type Scope = ReturnType<SourceCode["getScope"]>;

/** A pattern cut at its outermost alternation, with what its fix writes. */
type Split = {
  /** The pattern's flags, written only for a regex literal. */
  flags: string;

  /** Whether the fix wraps it in a `new RegExp(…)` of its own. */
  isRegexLiteral: boolean;
} & Alternation;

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
 * Finds the global `RegExp` call whose first argument holds a piece of text,
 * looking up only through what assembles a pattern's text: a `+`, a
 * conditional's branch, a template's substitution, `String.raw`, and an array
 * whose `.join(…)` is called.
 *
 * @returns the call and whether the piece is that whole argument, or
 *   `undefined` when no such call holds it.
 */
function findRegExpCall({
  node,
  sourceCode,
}: {
  /** The literal or template to start from. */
  node: Rule.Node;

  /** The file's source code. */
  sourceCode: SourceCode;
}): { call: RegExpCall; isWholeArgument: boolean } | undefined {
  let child = node;
  let isWholeArgument = true;

  for (let parent = child.parent; ; parent = child.parent) {
    switch (parent?.type) {
      case "ArrayExpression": {
        const join = joinCallOf(parent);

        if (join === undefined) {
          return undefined;
        }

        child = join;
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

      case "ConditionalExpression": {
        if (parent.test === child) {
          return undefined;
        }

        break;
      }

      case "LogicalExpression": {
        // A long string on the left of `&&` is truthy, so never the value.
        if (parent.operator === "&&" && parent.left === child) {
          return undefined;
        }

        break;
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
        if (!isWrapper(parent)) {
          return undefined;
        }

        break;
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
 * Reads whether a node only passes one of its operands' values on, such as
 * `??` or TypeScript's `as`, so a piece inside it is still the pattern's.
 *
 * @param node - the parent to read, `null` above the program.
 * @returns `true` for a wrapper the pattern's text passes through.
 */
function isWrapper(node: null | Rule.Node): node is Rule.Node {
  return WRAPPERS.has(node?.type);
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
  unit: Node;
}): { reach: number; width: number } {
  const width = widthOf({ node: piece, sourceCode });
  const before = lineBefore({ node: unit, sourceCode });
  const [upToBreak] = UP_TO_BREAK.exec(before) ?? [];

  if (
    upToBreak === undefined ||
    sourceCode.getLoc(unit).start.line !== sourceCode.getLoc(piece).end.line
  ) {
    return { reach: width, width };
  }

  const indent = before.length - before.trimStart().length;
  const own =
    before.slice(upToBreak.length).trimStart() +
    sourceCode.text.slice(
      sourceCode.getRange(unit)[0],
      sourceCode.getRange(piece)[1]
    );

  return {
    reach: Math.min(
      width,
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
 *   of a global `RegExp` call's first argument.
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
      piece,
      readSource,
      target,
    }: {
      /** The node measured and underlined. */
      piece: Node;

      /**
       * Reads the whole pattern the piece holds, when the fix may rewrite it,
       * only once the piece is reported, since it walks scopes.
       */
      readSource: () => undefined | WholeSource;

      /** The node the fix replaces. */
      target: Node;
    }): void {
      const { reach, width } = reachOf({ piece, sourceCode, unit: target });

      if (reach <= max) {
        return;
      }

      const source = readSource();
      const split = source === undefined ? undefined : splitSource(source);

      context.report({
        data: {
          column: String(width),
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
        messageId: "long",
      });
    }

    /**
     * Reads whether a one-line piece plainly ends within `max`, by its UTF-16
     * column, which counts no fewer columns than its code points, so the
     * measuring and the scope walks are skipped for it.
     *
     * @param piece - the literal, or a template's piece.
     * @returns `true` when it can't be reported.
     */
    function endsWithin(piece: Node): boolean {
      const { end, start } = sourceCode.getLoc(piece);

      return start.line === end.line && end.column <= max;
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
              findRegExpCall({ node, sourceCode })?.isWholeArgument === true ||
              !canWriteFix({ names: ["RegExp", "String"], node })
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

        if (typeof value !== "string" || endsWithin(node)) {
          return;
        }

        const owner = findRegExpCall({ node, sourceCode });

        if (owner === undefined) {
          return;
        }

        check({
          piece: node,
          readSource: () =>
            owner.isWholeArgument && canWriteFix({ names: ["String"], node })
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
        if (template.quasis.every((quasi) => endsWithin(quasi))) {
          return;
        }

        const owner = findRegExpCall({ node: template, sourceCode });

        if (owner === undefined) {
          return;
        }

        const { parent, quasis } = template;
        const isTagged = parent.type === "TaggedTemplateExpression";
        const target = isTagged ? parent : template;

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
            piece: quasi,
            readSource: () =>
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
