import { parse, type ParseError, printParseErrorCode } from "jsonc-parser";
import { existsSync } from "node:fs";
import path from "node:path";

import type { RootFacts } from "./repo.ts";

import { BadgeError } from "./errors.ts";
import { readText } from "./manifest.ts";

/** The repo's OKF bundles, as okf-tools' config names them. */
export type Bundles = {
  /** The folders, unchecked. */
  folders: unknown;

  /** The setting that holds them, for a message. */
  setting: string;
};

/** okf-tools' own config file, at the repo root, as JSON with comments. */
const CONFIG_FILE = "okf.config.json";

/**
 * Reads the bundles from okf-tools' config: `okf.config.json` when the repo
 * has one, else the `okf` key of the root `package.json`.
 *
 * @param root - The root's facts.
 * @returns The bundles, and the setting that names them.
 * @throws {@link BadgeError} When `okf.config.json` can't be read or parsed.
 */
export function readBundles(root: RootFacts): Bundles {
  const configPath = path.join(root.dir, CONFIG_FILE);

  if (!existsSync(configPath)) {
    return { folders: root.manifest.okf?.bundles, setting: "okf.bundles" };
  }

  const errors: ParseError[] = [];
  const text = readText({ file: CONFIG_FILE, path: configPath });

  // okf-tools allows a byte order mark, which the parser refuses.
  const config: unknown = parse(text.replace(/^\uFEFF/u, ""), errors, {
    allowTrailingComma: true,
  });

  const [error] = errors;

  if (error !== undefined) {
    throw new BadgeError(
      `${CONFIG_FILE}: isn't valid JSON ` +
        `(${printParseErrorCode(error.error)} at character ` +
        `${String(error.offset + 1)})`
    );
  }

  const { bundles } = (config ?? {}) as {
    /** The bundles' folders. */
    bundles?: unknown;
  };

  return { folders: bundles, setting: `${CONFIG_FILE}'s bundles` };
}
