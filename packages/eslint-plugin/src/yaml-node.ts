/** An anchor, such as `&n`, as the YAML parser gives it. */
export type YamlAnchor = {
  /** The anchor's name, without its `&`. */
  name: string;

  /**
   * The `YAMLWithMeta` node that holds it and the node it marks, which
   * starts where the anchor, or a tag before it, does.
   */
  parent: unknown;
};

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
 * Tells whether a YAML node is an alias, such as `*n`.
 *
 * @param node - the node to check.
 * @returns whether it's an alias, with the anchor name it repeats.
 */
export function isAlias(node: YamlNode): node is { name: string } & YamlNode {
  return node.type === "YAMLAlias";
}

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
 * Reads a pair's key, through any tag or anchor on it, and through an alias
 * key, such as `*n`, to the node its anchor marks.
 *
 * - An alias reads the last anchor of its name that starts before it, as
 *   YAML does, so an anchor of the same name further on, such as one inside
 *   the pair's own value, doesn't change an ancestor's key.
 *
 * - An alias whose anchor marks a mapping or a list, or none before it, has
 *   no value.
 *
 * @returns the key's scalar value, or `undefined` for none.
 */
export function keyOf({
  anchors,
  key,
}: {
  /** Each anchor in the file so far, in source order. */
  anchors: readonly YamlAnchor[];

  /** The key node, or `null` when it's empty. */
  key: unknown;
}): unknown {
  if (!isNode(key)) {
    return undefined;
  }

  if (isAlias(key)) {
    const marked = anchors.findLast(
      ({ name, parent }) =>
        name === key.name && isNode(parent) && parent.range[0] < key.range[0]
    )?.parent;

    return isNode(marked) ? unwrapMeta(marked)?.value : undefined;
  }

  return unwrapMeta(key)?.value;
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
