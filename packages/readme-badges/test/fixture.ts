/*
 * Scratch repos for the tests, under the OS temp folder, from fabricated
 * files.
 *
 * - The owner `acme` and the repo `widget_kit` differ from the package's
 *   name, `@acme/widget`, and the `_` exercises shields.io's escaping.
 */

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import type { BadgeContext } from "../src/badges.ts";
import type { Manifest } from "../src/manifest.ts";

import { loadRoot } from "../src/repo.ts";

/** A scratch repo's files, by path from its root; `null` leaves one out. */
export type Files = Record<string, null | string>;

/** The fabricated repository every fixture's `repository` names. */
export const REPOSITORY_URL = "git+https://github.com/acme/widget_kit.git";

/** The published package's manifest most tests start from. */
export const PACKAGE_MANIFEST: Manifest = {
  engines: { node: ">=22 <25" },
  license: "MIT",
  name: "@acme/widget",
  peerDependencies: { eslint: "^10.0.0", "left-pad": "^1.0.0", vitest: "*" },
  peerDependenciesMeta: { vitest: { optional: true } },
  repository: {
    directory: "packages/widget",
    type: "git",
    url: REPOSITORY_URL,
  },
  types: "./dist/index.d.ts",
};

/** The root manifest most tests start from. */
export const ROOT_MANIFEST: Manifest = {
  devDependencies: {
    eslint: "10.0.0",
    typescript: "catalog:",
    vitest: "5.0.0",
  },
  engines: { node: ">=26" },
  license: "MIT",
  name: "widget-root",
  okf: { bundles: ["docs/decisions"] },
  packageManager: "pnpm@12.22.0",
  private: true,
  repository: { type: "git", url: REPOSITORY_URL },
};

/** The files most tests' repos hold. */
export const DEFAULT_FILES: Files = {
  ".git/HEAD": "ref: refs/heads/main\n",
  ".github/workflows/ci.yml": "name: CI\n",
  ".github/workflows/scorecard.yml": "name: Scorecard\n",
  "docs/decisions/index.md": '---\nokf_version: "0.2"\n---\n\n# Decisions\n',
  "docs/decisions/widget.md": "# Widget\n",
  LICENSE: "MIT License\n",
  "package.json": json(ROOT_MANIFEST),
  "packages/widget/package.json": json(PACKAGE_MANIFEST),
  "packages/widget/README.md": "# @acme/widget\n\n- A widget.\n",
  "pnpm-workspace.yaml":
    "catalog:\n  # Pinned.\n  typescript: 6.0.3\n  vitest: 5.0.0\n\n" +
    "overrides:\n  typescript: 5.0.0\n",
};

/** A folder's name in decomposed Unicode, as macOS may keep it. */
export const DECOMPOSED = "cafe\u0301";

/** The same name composed, as git on macOS commits it. */
export const COMPOSED = "caf\u00E9";

/** Every scratch folder made, removed by {@link removeRepos}. */
const MADE: string[] = [];

/**
 * Makes a root's decomposed folder answer to its composed name too, so a test
 * sees on Linux what macOS does by itself.
 */
export function aliasComposed({
  composed = COMPOSED,
  decomposed = DECOMPOSED,
  root,
}: {
  /** The composed name, {@link COMPOSED} unless given. */
  composed?: string;

  /** The folder's name, {@link DECOMPOSED} unless given. */
  decomposed?: string;

  /** The repo's root, which holds the folder. */
  root: string;
}): void {
  if (!existsSync(path.join(root, composed))) {
    symlinkSync(decomposed, path.join(root, composed));
  }
}

/**
 * Builds a badge context over a scratch repo.
 *
 * @returns The context.
 */
export function contextFor({
  config = {},
  directory = "packages/widget",
  files = {},
  manifest = PACKAGE_MANIFEST,
}: {
  /** The `jj-kit.badges` settings. */
  config?: BadgeContext["config"];

  /** The README's folder from the root. */
  directory?: string;

  /** Files to add, replace or, with `null`, leave out. */
  files?: Files;

  /** The README's manifest. */
  manifest?: Manifest;
}): BadgeContext {
  return {
    branch: "main",
    config,
    directory,
    manifest,
    repository: { name: "widget_kit", owner: "acme" },
    root: loadRoot(makeRepo(files)),
    workflow: "ci.yml",
  };
}

/**
 * Writes a manifest as `package.json` text.
 *
 * @param manifest - The manifest.
 * @returns Its JSON, two-space indented, with a final newline.
 */
export function json(manifest: Manifest): string {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

/**
 * Makes a scratch repo from the default files and the given ones.
 *
 * @param files - Files to add, replace or, with `null`, leave out.
 * @returns The repo's root folder.
 */
export function makeRepo(files: Files = {}): string {
  const root = mkdtempSync(path.join(tmpdir(), "readme-badges-"));

  MADE.push(root);

  for (const [file, text] of Object.entries({ ...DEFAULT_FILES, ...files })) {
    if (text !== null) {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), text);
    }
  }

  return root;
}

/** Removes every scratch repo made so far. */
export function removeRepos(): void {
  for (const root of MADE.splice(0)) {
    rmSync(root, { force: true, recursive: true });
  }
}
