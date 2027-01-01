/** A failure the command reports by its message and exits 1 for. */
export class CreateError extends Error {
  override name = "CreateError";
}

/** A wrong argument, which the command reports with its usage. */
export class UsageError extends Error {
  override name = "UsageError";
}

/**
 * Says whether the system refused something, such as writing to a folder that's
 * read-only or on a full disk. Its message says what was refused, and the path
 * too, except when a write runs out of space.
 *
 * @param error - The thrown value.
 * @returns Whether it did.
 */
export function isSystemError(error: unknown): error is Error {
  return error instanceof Error && "syscall" in error;
}

/**
 * Reads a thrown value's message.
 *
 * @param error - The thrown value.
 * @returns Its message, or the value as text when it isn't an `Error`.
 */
export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
