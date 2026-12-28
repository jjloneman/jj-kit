import type { SourceCode } from "eslint";

/** A function written in a call's arguments. */
export type InlineFunction = Extract<
  Node,
  { type: "ArrowFunctionExpression" | "FunctionExpression" }
>;

/**
 * Any syntax node, named through `SourceCode` so the plugin needs no
 * `@types/estree` of its own.
 */
export type Node = Parameters<SourceCode["getScope"]>[0];

/** A table of tests or of `describe` blocks, such as `test.each(rows)(…)`. */
export type Table = {
  /** The call's arguments, the title first. */
  args: TestCall["arguments"];

  /** The rows' list, or the template that holds them. */
  rows: Node | undefined;
};

/** A call, as ESLint hands one to a rule's `CallExpression` listener. */
export type TestCall = Extract<Node, { type: "CallExpression" }>;

/** How a file calls one of Vitest's functions that take a name and a body. */
type Runner = {
  /**
   * The members that are called first, and return the function that takes the
   * name and body, such as `each` in `test.each(rows)`.
   */
  builders: ReadonlySet<string>;

  /** Whether it's a member of `test` too, as in `test.describe`. */
  isOnTest: boolean;

  /** The members that are the function themselves, such as `only`. */
  modifiers: ReadonlySet<string>;

  /** The names it goes by, unless a file renames it. */
  names: ReadonlySet<string>;
};

/** One of TypeScript's type-only nodes, which ESLint's own types leave out. */
type TypeWrapper = {
  /** The expression whose type it changes. */
  expression: Node;
};

/** One name in a scope, with what defines it. */
type Variable = NonNullable<
  ReturnType<ReturnType<SourceCode["getScope"]>["set"]["get"]>
>;

/** `describe`'s chain, with the keys Vitest 5.1.2 has, plus `sequential`. */
const DESCRIBE: Runner = {
  builders: new Set(["each", "for", "runIf", "skipIf"]),
  isOnTest: true,
  modifiers: new Set([
    "concurrent",
    "only",
    "sequential",
    "shuffle",
    "skip",
    "todo",
  ]),
  names: new Set(["describe", "suite"]),
};

/**
 * `test`'s chain: the keys Vitest 5.1.2 has, plus `sequential`, which earlier
 * versions have.
 *
 * - `extend`, `override` and `scoped`, `override`'s deprecated name, return a
 *   whole `test`; the other builders are Vitest's table and conditional forms.
 */
const TEST: Runner = {
  builders: new Set([
    "each",
    "extend",
    "for",
    "override",
    "runIf",
    "scoped",
    "skipIf",
  ]),
  isOnTest: false,
  modifiers: new Set([
    "concurrent",
    "fails",
    "only",
    "sequential",
    "skip",
    "todo",
  ]),
  names: new Set(["it", "test"]),
};

/** The members that take a table's rows. */
const TABLE_MEMBERS: ReadonlySet<string> = new Set(["each", "for"]);

/**
 * TypeScript's nodes that change only an expression's type, such as
 * `test.extend({}) as DbTest`.
 */
const TYPE_WRAPPERS: ReadonlySet<string> = new Set([
  "TSAsExpression",
  "TSNonNullExpression",
  "TSSatisfiesExpression",
  "TSTypeAssertion",
]);

/**
 * Reads a call as a table of tests or of `describe` blocks, such as
 * `test.each(rows)("…", …)` or its template form.
 *
 * - It finds `test`, `it`, `describe` and `suite` by name, as
 *   {@link findTestFunction} does, and `describe` and `suite` as members of a
 *   `test` too.
 *
 * @returns the table, or `undefined` for any other call.
 */
export function findTable({
  call,
  sourceCode,
}: {
  /** The call to read. */
  call: TestCall;

  /** The file's source. */
  sourceCode: SourceCode;
}): Table | undefined {
  const { callee } = call;

  if (
    callee.type !== "CallExpression" &&
    callee.type !== "TaggedTemplateExpression"
  ) {
    return undefined;
  }

  const isTemplate = callee.type === "TaggedTemplateExpression";

  const isTable = [DESCRIBE, TEST].some((runner) =>
    isRunnerMember({
      members: TABLE_MEMBERS,
      node: isTemplate ? callee.tag : callee.callee,
      runner,
      seen: new Set(),
      sourceCode,
    })
  );

  return isTable
    ? {
        args: call.arguments,
        rows: isTemplate ? callee.quasi : callee.arguments[0],
      }
    : undefined;
}

/**
 * Finds the function that holds a test's body, when a call is a test and
 * writes the function in its own arguments.
 *
 * - A test is a call of `test` or `it`, of an import renamed from either, or
 *   of a variable set from one, such as by `test.extend(…)`, with any of
 *   Vitest's modifiers.
 *
 * - It goes by name, not by where the name comes from, so `node:test`'s `test`
 *   counts too, and one a file imports under another name, such as `dbTest`,
 *   doesn't.
 *
 * @returns the function, or `undefined` for any other call, such as a
 *   `test.todo("…")` or a test whose function is named or wrapped.
 */
export function findTestFunction({
  call,
  sourceCode,
}: {
  /** The call to read. */
  call: TestCall;

  /** The file's source. */
  sourceCode: SourceCode;
}): InlineFunction | undefined {
  return isRunner({
    node: call.callee,
    runner: TEST,
    seen: new Set(),
    sourceCode,
  })
    ? call.arguments.findLast(
        (argument) =>
          argument.type === "ArrowFunctionExpression" ||
          argument.type === "FunctionExpression"
      )
    : undefined;
}

/**
 * Finds the variable an identifier names, from its own scope outward.
 *
 * @returns the variable, or `undefined` for a global.
 */
export function findVariable({
  identifier,
  sourceCode,
}: {
  /** The identifier. */
  identifier: Extract<Node, { type: "Identifier" }>;

  /** The file's source. */
  sourceCode: SourceCode;
}): undefined | Variable {
  let scope: null | ReturnType<SourceCode["getScope"]> =
    sourceCode.getScope(identifier);

  while (scope !== null) {
    const variable = scope.set.get(identifier.name);

    if (variable !== undefined) {
      return variable;
    }

    scope = scope.upper;
  }

  return undefined;
}

/**
 * Reads through TypeScript's casts, `satisfies` and `!` to the value they
 * change only the type of.
 *
 * @param node - the expression.
 * @returns the value inside, or the expression itself.
 */
export function unwrapType(node: Node): Node {
  return TYPE_WRAPPERS.has(node.type)
    ? unwrapType((node as unknown as TypeWrapper).expression)
    : node;
}

/**
 * Tells whether an expression is one of Vitest's functions that take a name and
 * a body, such as `test.only`.
 *
 * @returns whether it is.
 */
function isRunner({
  node,
  runner,
  seen,
  sourceCode,
}: {
  /** The expression, such as a call's callee. */
  node: Node;

  /** The function to look for. */
  runner: Runner;

  /**
   * The variables already followed, so two that are set from each other end
   * the search.
   */
  seen: Set<Variable>;

  /** The file's source. */
  sourceCode: SourceCode;
}): boolean {
  switch (node.type) {
    case "CallExpression": {
      return isRunnerMember({
        members: runner.builders,
        node: node.callee,
        runner,
        seen,
        sourceCode,
      });
    }

    case "Identifier": {
      if (runner.names.has(node.name)) {
        return true;
      }

      const variable = findVariable({ identifier: node, sourceCode });

      if (variable === undefined || seen.has(variable)) {
        return false;
      }

      seen.add(variable);

      return variable.defs.some((definition) => {
        const source = definition.node as Node;

        if (source.type === "ImportSpecifier") {
          return (
            source.imported.type === "Identifier" &&
            runner.names.has(source.imported.name)
          );
        }

        return (
          source.type === "VariableDeclarator" &&
          source.id.type === "Identifier" &&
          source.init !== null &&
          source.init !== undefined &&
          isRunner({ node: source.init, runner, seen, sourceCode })
        );
      });
    }

    case "MemberExpression": {
      return (
        isRunnerMember({
          members: runner.modifiers,
          node,
          runner,
          seen,
          sourceCode,
        }) ||
        (runner.isOnTest &&
          isRunnerMember({
            members: runner.names,
            node,
            runner: TEST,
            seen,
            sourceCode,
          }))
      );
    }

    // The table form, as in `test.each` followed by a template.
    case "TaggedTemplateExpression": {
      return isRunnerMember({
        members: runner.builders,
        node: node.tag,
        runner,
        seen,
        sourceCode,
      });
    }

    default: {
      return (
        TYPE_WRAPPERS.has(node.type) &&
        isRunner({
          node: unwrapType(node),
          runner,
          seen,
          sourceCode,
        })
      );
    }
  }
}

/**
 * Tells whether an expression is one of the given members of such a function.
 *
 * @returns whether it is.
 */
function isRunnerMember({
  members,
  node,
  runner,
  seen,
  sourceCode,
}: {
  /** The members' names. */
  members: ReadonlySet<string>;

  /** The expression. */
  node: Node;

  /** The function to look for. */
  runner: Runner;

  /** The variables already followed. */
  seen: Set<Variable>;

  /** The file's source. */
  sourceCode: SourceCode;
}): boolean {
  return (
    node.type === "MemberExpression" &&
    node.property.type === "Identifier" &&
    !node.computed &&
    members.has(node.property.name) &&
    isRunner({ node: node.object, runner, seen, sourceCode })
  );
}
