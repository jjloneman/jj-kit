/** Sorts a mapping's keys alphabetically, ignoring case. */
export const ALPHABETICAL = { caseSensitive: false, type: "asc" } as const;

/**
 * One `jsonc/sort-keys` or `yml/sort-keys` option, which take the same shape:
 * an order, and the objects or mappings it applies to.
 */
export type KeyOrder = {
  /** The keys whose order carries meaning, then the rest alphabetized. */
  order: ({ order: typeof ALPHABETICAL } | string)[];

  /** A regex source matched against an object's or a mapping's path. */
  pathPattern: string;
};

/**
 * One sort-keys option: the objects whose path matches `pathPattern` list
 * `keys` first, in that order, then any other key alphabetized.
 *
 * @returns the rule option.
 */
export function documentedOrder({
  keys,
  pathPattern,
}: {
  /** The keys whose order carries meaning, in that order. */
  keys: readonly string[];

  /**
   * A regex source matched against an object's path, such as
   * `jobs.lint.steps[0]`; the root's path is empty.
   */
  pathPattern: string;
}): KeyOrder {
  return { order: [...keys, { order: ALPHABETICAL }], pathPattern };
}
