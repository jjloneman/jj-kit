import { readFileSync } from "node:fs";
import path from "node:path";

/** The tools the hooks run, by package name. */
export type ToolName = "@jjloneman/okf-tools" | "eslint" | "prettier";

/** The part of a tool's `package.json` that names its command. */
type ToolManifest = {
  /** One command's path, or a map of command names to paths. */
  bin?: Record<string, unknown> | string;
};

/** The name each package's `bin` map gives its command. */
const COMMANDS: Readonly<Record<ToolName, string>> = {
  "@jjloneman/okf-tools": "okf",
  eslint: "eslint",
  prettier: "prettier",
};

/** The read errors that mean the tool's manifest isn't there. */
const MISSING_CODES: ReadonlySet<string> = new Set([
  "EISDIR",
  "ELOOP",
  "ENOENT",
  "ENOTDIR",
]);

/**
 * Finds a tool's command in the repo's own install, as `pnpm exec` would,
 * without a `PATH` lookup or another pnpm start.
 *
 * @returns the command's absolute path, or `undefined` when the repo
 *   doesn't install the tool.
 * @throws when the tool's manifest can't be read for another reason, such as
 *   its permissions, or isn't valid JSON.
 */
export function resolveToolBin({
  name,
  root,
}: {
  /** The tool's package name. */
  name: ToolName;

  /** The repo root, whose `node_modules` holds the tool. */
  root: string;
}): string | undefined {
  /*
   * The manifest is read through the repo's own link, not Node's resolver.
   * - The resolver also searches parent folders, `NODE_PATH` and the global
   *   folders.
   *
   * - It returns the real path, which a global store or a linked
   *   `node_modules` puts outside the repo.
   */
  const folder = path.join(root, "node_modules", name);
  const manifest = readManifest(path.join(folder, "package.json"));

  // ESLint's and okf-tools' `bin` is a map, and Prettier's a string.
  const bin =
    typeof manifest?.bin === "string"
      ? manifest.bin
      : manifest?.bin?.[COMMANDS[name]];

  return typeof bin === "string" && bin !== ""
    ? path.resolve(folder, bin)
    : undefined;
}

/**
 * Reads a tool's manifest.
 *
 * @param manifestPath - the path to its `package.json`.
 * @returns the manifest, or `undefined` when it's missing or isn't an object.
 * @throws when it can't be read for another reason, or isn't valid JSON.
 */
function readManifest(manifestPath: string): ToolManifest | undefined {
  let text: string;

  try {
    text = readFileSync(manifestPath, "utf8");
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      typeof error.code === "string" &&
      MISSING_CODES.has(error.code)
    ) {
      return undefined;
    }

    throw error;
  }

  let manifest: unknown;

  try {
    manifest = JSON.parse(text);
  } catch (error) {
    throw new Error(`${manifestPath} isn't valid JSON: ${String(error)}`, {
      cause: error,
    });
  }

  return typeof manifest === "object" && manifest !== null
    ? manifest
    : undefined;
}
