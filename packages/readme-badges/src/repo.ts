import { existsSync } from "node:fs";
import path from "node:path";

import { BadgeError } from "./errors.ts";
import { type Manifest, parseManifest, readText } from "./manifest.ts";

/** What the badges read from the repo's root folder. */
export type RootFacts = {
  /** The root folder's absolute path. */
  dir: string;

  /** Whether the repo uses pnpm, whose `pnpm pack` reads `publishConfig`. */
  isPnpm: boolean;

  /** The root `package.json`. */
  manifest: Manifest;

  /** The root `package.json`'s text, with LF line endings. */
  manifestText: string;

  /** `pnpm-workspace.yaml`'s text, with LF line endings, if there is one. */
  workspaceText: string | undefined;
};

/** The files whose folder is a repo's root. */
const ROOT_MARKERS = [".git", "pnpm-workspace.yaml"] as const;

/** pnpm's lockfile, which marks a pnpm repo with no workspace file. */
const LOCKFILE = "pnpm-lock.yaml";

/** pnpm's workspace file, which holds the catalog. */
const WORKSPACE_FILE = "pnpm-workspace.yaml";

/**
 * Finds the repo's root: the nearest folder, from `dir` up, holding `.git`
 * or `pnpm-workspace.yaml`.
 *
 * - `.git` is a file in a worktree, so any entry by that name counts.
 *
 * @param dir - The folder to start from.
 * @returns The root's absolute path.
 * @throws {@link BadgeError} When no folder up to the filesystem's root has
 *   one.
 */
export function findRoot(dir: string): string {
  let current = path.resolve(dir);

  for (;;) {
    if (ROOT_MARKERS.some((marker) => existsSync(path.join(current, marker)))) {
      return current;
    }

    const parent = path.dirname(current);

    if (parent === current) {
      throw new BadgeError(
        `no folder above it holds .git or ${WORKSPACE_FILE}, so its repo ` +
          `root is unknown`
      );
    }

    current = parent;
  }
}

/**
 * Reads what the badges need from the root folder.
 *
 * - A root with no `package.json`, such as a repo whose package lives in a
 *   folder, reads as an empty one, so only the badges that need it are left
 *   out.
 *
 * @param dir - The root's absolute path.
 * @returns The root's facts.
 */
export function loadRoot(dir: string): RootFacts {
  const manifestPath = path.join(dir, "package.json");
  const manifestText = existsSync(manifestPath)
    ? toLf(readText({ file: "package.json", path: manifestPath }))
    : "{}";
  const manifest = parseManifest({ file: "package.json", text: manifestText });
  const workspacePath = path.join(dir, WORKSPACE_FILE);
  const workspaceText = existsSync(workspacePath)
    ? toLf(readText({ file: WORKSPACE_FILE, path: workspacePath }))
    : undefined;

  return {
    dir,
    isPnpm:
      workspaceText !== undefined ||
      existsSync(path.join(dir, LOCKFILE)) ||
      (manifest.packageManager?.startsWith("pnpm@") ?? false),
    manifest,
    manifestText,
    workspaceText,
  };
}

/**
 * Turns CRLF line endings into LF, as GitHub serves a file git stores with
 * LF.
 *
 * @param text - The text.
 * @returns The text with LF line endings.
 */
export function toLf(text: string): string {
  return text.replaceAll("\r\n", "\n");
}
