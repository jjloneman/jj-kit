/** Sorts a mapping's keys alphabetically, ignoring case. */
export const ALPHABETICAL = { caseSensitive: false, type: "asc" } as const;

/**
 * One `jsonc/sort-keys` or `yml/sort-keys` option, which take the same shape:
 * an order, and the objects or mappings it applies to.
 */
export type KeyOrder = {
  /**
   * The keys pinned first, then the rest alphabetized, then the keys pinned
   * last; the alphabetical group names its keys by `keyPattern`.
   */
  order: (
    | {
        /**
         * A regex source for the keys the group sorts, every key but the
         * pinned-last ones; absent when none are pinned last.
         */
        keyPattern?: string;

        /** How the group sorts them. */
        order: typeof ALPHABETICAL;
      }
    | string
  )[];

  /** A regex source matched against an object's or a mapping's path. */
  pathPattern: string;
};

/**
 * One sort-keys option: the objects whose path matches `pathPattern` list
 * `first`, in that order, then every other key alphabetized, then `last`.
 *
 * - The alphabetical group's `keyPattern` leaves out `last`, so those keys
 *   fall through to their own entries after it.
 *
 * @returns the rule option.
 */
export function keyOrder({
  first = [],
  last = [],
  pathPattern,
}: {
  /** The keys pinned first, in order; none by default. */
  first?: readonly string[] | undefined;

  /** The keys pinned last, in order, such as a long `steps`; none by default. */
  last?: readonly string[] | undefined;

  /**
   * A regex source matched against an object's path, such as
   * `jobs.lint.steps[0]`; the root's path is empty.
   */
  pathPattern: string;
}): KeyOrder {
  const rest =
    last.length > 0
      ? {
          keyPattern: `^(?!(?:${last.map(escapeKey).join("|")})$)`,
          order: ALPHABETICAL,
        }
      : { order: ALPHABETICAL };

  return { order: [...first, rest, ...last], pathPattern };
}

/**
 * Escapes a key for use inside a regex source.
 *
 * @param key - the key, such as `runs-on`.
 * @returns the key with every regex metacharacter escaped.
 */
function escapeKey(key: string): string {
  return key.replaceAll(/[$()*+.?[\\\]^{|}]/gu, String.raw`\$&`);
}
