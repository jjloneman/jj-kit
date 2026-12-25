import type { SourceCode } from "eslint";

/** A function written in a call's arguments. */
export type InlineFunction = Extract<
  Node,
  { type: "ArrowFunctionExpression" | "FunctionExpression" }
>;

/** A call, as ESLint hands one to a rule's `CallExpression` listener. */
export type TestCall = Extract<Node, { type: "CallExpression" }>;

/**
 * Any syntax node, named through `SourceCode` so the plugin needs no
 * `@types/estree` of its own.
 */
type Node = Parameters<SourceCode["getScope"]>[0];

/** One of TypeScript's type-only nodes, which ESLint's own types leave out. */
type TypeWrapper = {
  /** The expression whose type it changes. */
  expression: Node;
};

/** One name in a scope, with what defines it. */
type Variable = NonNullable<
  ReturnType<ReturnType<SourceCode["getScope"]>["set"]["get"]>
>;

/**
 * The members of `test` that are called first, and return the function that
 * takes a test's name and body, such as `test.each(rows)`.
 *
 * - `extend` and `override` return a whole `test`; the others are Vitest's
 *   table and conditional forms.
 */
const BUILDERS: ReadonlySet<string> = new Set([
  "each",
  "extend",
  "for",
  "override",
  "runIf",
  "skipIf",
]);

/**
 * The members of `test` that are a `test` themselves, such as `test.only`:
 * the keys Vitest 5.1.2 chains, plus `sequential`, which earlier versions
 * have.
 */
const MODIFIERS: ReadonlySet<string> = new Set([
  "concurrent",
  "fails",
  "only",
  "sequential",
  "skip",
  "todo",
]);

/** The names a test function goes by, unless a file renames it. */
const TEST_NAMES: ReadonlySet<string> = new Set(["it", "test"]);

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
  return isTest({ node: call.callee, seen: new Set(), sourceCode })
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
function findVariable({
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
 * Tells whether an expression is a test function, one that takes a test's name
 * and body.
 *
 * @returns whether it is.
 */
function isTest({
  node,
  seen,
  sourceCode,
}: {
  /** The expression, such as a call's callee. */
  node: Node;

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
      return isTestMember({
        members: BUILDERS,
        node: node.callee,
        seen,
        sourceCode,
      });
    }

    case "Identifier": {
      if (TEST_NAMES.has(node.name)) {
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
            TEST_NAMES.has(source.imported.name)
          );
        }

        return (
          source.type === "VariableDeclarator" &&
          source.id.type === "Identifier" &&
          source.init !== null &&
          source.init !== undefined &&
          isTest({ node: source.init, seen, sourceCode })
        );
      });
    }

    case "MemberExpression": {
      return isTestMember({ members: MODIFIERS, node, seen, sourceCode });
    }

    // The table form, as in `test.each` followed by a template.
    case "TaggedTemplateExpression": {
      return isTestMember({
        members: BUILDERS,
        node: node.tag,
        seen,
        sourceCode,
      });
    }

    default: {
      return (
        TYPE_WRAPPERS.has(node.type) &&
        isTest({
          node: (node as unknown as TypeWrapper).expression,
          seen,
          sourceCode,
        })
      );
    }
  }
}

/**
 * Tells whether an expression is one of the given members of a test function.
 *
 * @returns whether it is.
 */
function isTestMember({
  members,
  node,
  seen,
  sourceCode,
}: {
  /** The members' names. */
  members: ReadonlySet<string>;

  /** The expression. */
  node: Node;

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
    isTest({ node: node.object, seen, sourceCode })
  );
}
