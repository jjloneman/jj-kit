/** A failure the command reports by its message and exits 2 for. */
export class DoctorError extends Error {
  override name = "DoctorError";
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
