/** The parts of a YAML node the kit's YAML rules read, of any kind. */
export type YamlNode = {
  /** Where the node starts and ends, quotes included. */
  loc: {
    /** The position just past its last character. */
    end: { column: number; line: number };

    /** The position of its first character. */
    start: { column: number; line: number };
  };

  /** The node that holds it, such as a pair's mapping; the root has none. */
  parent?: unknown;

  /** The source offsets of its first character and just past its last. */
  range: [number, number];

  /** The node's kind, such as `YAMLScalar` or `YAMLMapping`. */
  type: string;

  /** A scalar's parsed value, or the node a tag or anchor marks. */
  value?: unknown;
};

/**
 * Tells whether a value is a YAML AST node: an object with a `type`, a
 * `range` and a `loc`; an empty key, value or list entry is `null` instead.
 *
 * - A listener's parameter is `unknown`, since ESLint's types know only
 *   ESTree nodes, so each rule narrows what it reads through this guard.
 *
 * @param node - the value to check.
 * @returns whether it's a node.
 */
export function isNode(node: unknown): node is YamlNode {
  return (
    typeof node === "object" &&
    node !== null &&
    "type" in node &&
    "range" in node &&
    "loc" in node
  );
}

/**
 * Reads a pair's key, through any tag or anchor on it.
 *
 * @param key - the key node, or `null` when it's empty.
 * @returns the key's scalar value, or `undefined` for none.
 */
export function keyOf(key: unknown): unknown {
  return isNode(key) ? unwrapMeta(key)?.value : undefined;
}

/**
 * Unwraps a node's tag or anchor, such as `&checkout` or `!!str`, to the node
 * it marks, which GitHub and other readers see as the plain node.
 *
 * @param node - the node as parsed.
 * @returns the node under any tag or anchor, or `null` when it marks nothing.
 */
export function unwrapMeta(node: YamlNode): null | YamlNode {
  if (node.type !== "YAMLWithMeta") {
    return node;
  }

  return isNode(node.value) ? node.value : null;
}
