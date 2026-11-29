/**
 * Describes a caught value, which may not be an `Error`.
 *
 * @param error - the caught value.
 * @returns its message, or the value as a string.
 */
export function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
