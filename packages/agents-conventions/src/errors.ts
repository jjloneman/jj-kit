/** A problem in the file or its comments, whose message says what to fix. */
export class ConventionsError extends Error {
  /** The error's name, as a stack trace prints it. */
  override name = "ConventionsError";
}

/**
 * Reads a caught value's message.
 *
 * @param error - The caught value.
 * @returns Its message, or the value as text when it isn't an error.
 */
export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
