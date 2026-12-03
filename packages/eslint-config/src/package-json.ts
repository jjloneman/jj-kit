import { ALPHABETICAL, keyOrder, type KeyOrder } from "./key-order.ts";

/** The keys a `package.json` opens with by default, in this order. */
export const DEFAULT_PACKAGE_JSON_KEYS: readonly string[] = [
  "name",
  "version",
  "description",
];

/** A path's start, or the `.` before a key. */
const KEY_START = String.raw`(?:^|\.)`;

/** The keys whose order carries meaning, since the first match wins. */
const ORDERED_KEYS = String.raw`(?:exports|imports|typesVersions)`;

/** A path's end, or the `.` or `[` after a key. */
const KEY_END = String.raw`(?:$|[.[])`;

/** One `jsonc/sort-keys` option that `packageJsonOrder` returns. */
export type PackageJsonSortOption =
  | {
      /** Leaves the matched objects' keys in the order they're written. */
      order: { type: "ignore" };

      /** A regex source matched against an object's path. */
      pathPattern: string;
    }
  | {
      /** Sorts the matched objects' keys alphabetically, ignoring case. */
      order: typeof ALPHABETICAL;

      /** A regex source matched against an object's path. */
      pathPattern: string;
    }
  | KeyOrder;

/**
 * Builds `package.json`'s `jsonc/sort-keys` options, one per path; the first
 * whose `pathPattern` matches an object's path wins.
 *
 * - The root opens with `keys`, in that order, then every other key
 *   alphabetized.
 *
 * - `exports`, `imports` and `typesVersions` keep their order at any depth,
 *   `publishConfig.exports` included, since the first matching condition,
 *   range or pattern wins.
 *
 * - Every other object is alphabetized, `scripts` included: npm and pnpm find
 *   a `pre` or `post` hook by its name, not its place.
 *
 * - The rule never sorts arrays, so `files` negations keep working.
 *
 * - A repo that wires `jsonc/sort-keys` itself spreads the result after the
 *   severity, since the rule's options replace the kit's rather than adding
 *   to them.
 *
 * @example `["error", ...packageJsonOrder({ keys: ["name", "private"] })]`
 * @returns the rule's options, in the order they apply.
 */
export function packageJsonOrder({
  keys = DEFAULT_PACKAGE_JSON_KEYS,
}: {
  /**
   * The keys the root opens with, in order; `name`, `version` and
   * `description` by default.
   */
  keys?: readonly string[] | undefined;
} = {}): PackageJsonSortOption[] {
  return [
    keyOrder({ first: keys, pathPattern: "^$" }),
    {
      order: { type: "ignore" },
      pathPattern: KEY_START + ORDERED_KEYS + KEY_END,
    },
    { order: ALPHABETICAL, pathPattern: ".*" },
  ];
}
