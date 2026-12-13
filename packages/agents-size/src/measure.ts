import { accessSync, constants, statSync } from "node:fs";

/** Why a path has no size when nothing exists there. */
export const MISSING = "doesn't exist";

/** Why a path has no size when it's a folder or another non-file. */
export const NOT_A_FILE = "isn't a file";

/**
 * Reads a file's size.
 *
 * - A file its permission bits forbid reading fails, as `wc -c` does, though
 *   the size comes from its metadata, so a large file is never read into
 *   memory; Windows ACLs go unchecked, since `fs.access` ignores them.
 *
 * @param file - the file's absolute path.
 * @returns its size in bytes, or why it has none, worded to follow its path.
 */
export function measure(file: string): number | string {
  try {
    const stats = statSync(file);

    if (!stats.isFile()) {
      return NOT_A_FILE;
    }

    accessSync(file, constants.R_OK);

    return stats.size;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return MISSING;
    }

    return `can't be read: ${error instanceof Error ? error.message : String(error)}`;
  }
}
