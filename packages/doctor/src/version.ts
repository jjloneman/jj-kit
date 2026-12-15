/** An exact version, or the low end of a `~`, `^` or `>=` range. */
const LOW_END = /^(?:[~^]|>=)?\s*(?<version>\d+\.\d+\.\d+)$/u;

/**
 * Compares two `x.y.z` versions by number, for a sort.
 *
 * @returns Below 0 when `left` is older, above 0 when it's newer, or 0.
 */
export function compareVersions({
  left,
  right,
}: {
  /** The first version. */
  left: string;

  /** The second version. */
  right: string;
}): number {
  return left.localeCompare(right, "en", { numeric: true });
}

/**
 * Reads the oldest version a dependency's range allows.
 *
 * @param spec - The range, such as `^0.1.0`.
 * @returns The version, or `null` for any other form, such as `workspace:*`.
 */
export function lowEnd(spec: string): null | string {
  return LOW_END.exec(spec.trim())?.groups?.version ?? null;
}

/**
 * Sorts versions from oldest to newest.
 *
 * @param versions - The versions, left as they are.
 * @returns A sorted copy.
 */
export function sortVersions(versions: Iterable<string>): string[] {
  return [...versions].sort((left, right) => compareVersions({ left, right }));
}
