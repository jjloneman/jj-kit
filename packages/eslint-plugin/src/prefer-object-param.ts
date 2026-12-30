import type { Rule, SourceCode } from "eslint";

import type { Node } from "./test-call.ts";

import { type KitRule, ruleDocsUrl } from "./kit-rule.ts";

/** Any function with a body, as ESLint hands one to a listener. */
type FunctionNode = Extract<
  Node,
  {
    type:
      "ArrowFunctionExpression" | "FunctionDeclaration" | "FunctionExpression";
  }
>;

/**
 * What the rule reads of a node, TypeScript's own included, which ESLint's
 * types leave out.
 */
type Syntax = {
  /** A call's function. */
  callee?: Syntax;

  /** A variable's or a function's name. */
  id?: null | Syntax;

  /** An object property's key. */
  key?: Syntax;

  /** What an assignment writes to. */
  left?: Syntax;

  /** An identifier's text. */
  name?: unknown;

  /** The node around it; only the program has none. */
  parent: Syntax;

  /** A function's return type. */
  returnType?: Syntax;

  /** The node's kind. */
  type: string;

  /** A written type, or the node that wraps one. */
  typeAnnotation?: Syntax;

  /** The type a type reference names. */
  typeName?: Syntax;
};

/** Nodes whose value is, or holds, the value of a node inside them. */
const CARRIERS: ReadonlySet<string> = new Set([
  "ArrayExpression",
  "ConditionalExpression",
  "LogicalExpression",
  "ObjectExpression",
  "TSNonNullExpression",
]);

/** Nodes that always fix the signature of a function given to them. */
const RECEIVERS: ReadonlySet<string> = new Set([
  "AssignmentPattern",
  "Decorator",
  "JSXExpressionContainer",
  "JSXOpeningElement",
  "TaggedTemplateExpression",
  "TSSatisfiesExpression",
]);

/**
 * Finds the node that names a function: its own declaration, or the variable
 * it's bound to.
 *
 * @param node - the function.
 * @returns that node, or `undefined` for a function with no name of its own,
 *   such as a callback, and for one bound to a variable with a written type,
 *   which fixes its signature.
 */
function findDeclaration(node: FunctionNode): Node | undefined {
  if (node.type === "FunctionDeclaration") {
    return node;
  }

  const { parent } = node as unknown as Syntax;

  if (parent.type === "ExportDefaultDeclaration") {
    return node;
  }

  return parent.type === "VariableDeclarator" &&
    parent.id?.typeAnnotation === undefined
    ? (parent as unknown as Node)
    : undefined;
}

/**
 * Tells whether a name's use hands the function to something that fixes its
 * signature, such as a call's argument or a value with a written type.
 *
 * - A call, an export, a `typeof`, a member read and a `return` don't.
 *
 * @param use - the name where it's used, or a node that carries its value.
 * @returns whether it does.
 */
function isHandedOver(use: Syntax): boolean {
  const { parent } = use;

  if (RECEIVERS.has(parent.type)) {
    return true;
  }

  if (CARRIERS.has(parent.type)) {
    return isHandedOver(parent);
  }

  switch (parent.type) {
    case "AssignmentExpression": {
      return parent.left !== use && parent.left?.type === "MemberExpression";
    }

    case "CallExpression":
    case "NewExpression": {
      return parent.callee !== use;
    }

    // A shorthand property's key and value are two nodes, and the use is its
    // value.
    case "Property": {
      return parent.key !== use && isHandedOver(parent);
    }

    case "PropertyDefinition": {
      return parent.key !== use && parent.typeAnnotation !== undefined;
    }

    // `as const` writes no type of its own.
    case "TSAsExpression":
    case "TSTypeAssertion": {
      return (
        parent.typeAnnotation?.typeName?.name !== "const" ||
        isHandedOver(parent)
      );
    }

    case "VariableDeclarator": {
      return parent.id?.typeAnnotation !== undefined;
    }

    default: {
      return false;
    }
  }
}

/**
 * Tells whether something other than its author fixes a function's signature:
 * it's overloaded, or handed over by name, as in `rows.sort(byName)`.
 *
 * @returns whether something does.
 */
function isSignatureFixed({
  declaration,
  sourceCode,
}: {
  /** The node that names the function. */
  declaration: Node;

  /** The file. */
  sourceCode: SourceCode;
}): boolean {
  const { id } = declaration as unknown as Syntax;

  // An anonymous default export has no name to look up.
  if (!id) {
    return false;
  }

  // A declaration's own name comes first, before its parameters.
  return sourceCode
    .getDeclaredVariables(declaration)
    .slice(0, 1)
    .some(
      ({ defs, references }) =>
        defs.some((def) => (def.node as Syntax).type === "TSDeclareFunction") ||
        references.some(({ identifier }) =>
          isHandedOver(identifier as unknown as Syntax)
        )
    );
}

/**
 * Asks a named function with two or more parameters to take one object, so a
 * call names each value and no two of a type can be swapped.
 *
 * - It leaves alone a signature its author can't change: a callback, inline
 *   or passed by name, a function with a written type, an overload, and a type
 *   predicate, which can only name a parameter.
 */
export const PREFER_OBJECT_PARAM: KitRule = {
  /**
   * Checks each function with a body.
   *
   * @param context - the rule's context, from ESLint.
   * @returns the rule's listeners.
   */
  create(context: Rule.RuleContext): Rule.RuleListener {
    const { sourceCode }: { sourceCode: SourceCode } = context;

    /**
     * Reports a named function that takes several parameters by choice.
     *
     * @param node - the function.
     */
    function check(node: FunctionNode): void {
      const { returnType } = node as unknown as Syntax;

      // TypeScript's `this` parameter only types `this`; callers never pass it.
      const { length: count } = node.params.filter(
        (param) => param.type !== "Identifier" || param.name !== "this"
      );

      if (count < 2 || returnType?.typeAnnotation?.type === "TSTypePredicate") {
        return;
      }

      const declaration = findDeclaration(node);

      if (
        declaration === undefined ||
        isSignatureFixed({ declaration, sourceCode })
      ) {
        return;
      }

      const { id } = declaration as { id?: Node | null };

      context.report({
        data: { count: String(count) },
        messageId: "params",
        node: id ?? node,
      });
    }

    return {
      ArrowFunctionExpression: check,
      FunctionDeclaration: check,
      FunctionExpression: check,
    };
  },
  meta: {
    docs: {
      description:
        "Require a named function with two or more parameters to take one object.",
      recommended: true,
      url: ruleDocsUrl("prefer-object-param"),
    },

    // It reads JavaScript's functions, so ESLint refuses it, naming the rule,
    // on a file another language plugin parses.
    languages: ["js/js"],
    messages: {
      params:
        "Take one object instead of {{count}} parameters. When something else fixes this signature, bind the function to a `const` with that type.",
    },
    schema: [],
    type: "suggestion",
  },
};
