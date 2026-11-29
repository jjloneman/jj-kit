import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

/** The tools the hooks run, by package name. */
export type ToolName = "eslint" | "prettier";

/** The part of a tool's `package.json` that names its command. */
type ToolManifest = {
  /** One command's path, or a map of command names to paths. */
  bin?: Record<string, string> | string;
};

/**
 * Finds a tool's command in the repo's own install, as `pnpm exec` would,
 * without a `PATH` lookup or another pnpm start.
 *
 * @returns the command's absolute path, or `undefined` when the repo
 *   doesn't install the tool.
 */
export function resolveToolBin({
  name,
  root,
}: {
  /** The tool's package name, which is also its command's. */
  name: ToolName;

  /** The repo root, whose `node_modules` holds the tool. */
  root: string;
}): string | undefined {
  const require = createRequire(path.join(root, "package.json"));
  let manifestPath: string;

  try {
    manifestPath = require.resolve(`${name}/package.json`);
  } catch {
    return undefined;
  }

  const manifest = JSON.parse(
    readFileSync(manifestPath, "utf8")
  ) as ToolManifest;

  // ESLint's `bin` is a map and Prettier's a string.
  const bin =
    typeof manifest.bin === "string" ? manifest.bin : manifest.bin?.[name];

  return bin === undefined
    ? undefined
    : path.resolve(path.dirname(manifestPath), bin);
}
