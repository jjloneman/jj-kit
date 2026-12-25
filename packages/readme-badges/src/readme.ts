import { realpathSync } from "node:fs";
import path from "node:path";

import { buildRow } from "./badges.ts";
import { parseConfig } from "./config.ts";
import {
  overlayPublishConfig,
  parseRepository,
  readManifest,
  readText,
} from "./manifest.ts";
import { placeRow } from "./markers.ts";
import { composePath, findRoot, loadRoot, type RootFacts } from "./repo.ts";
import { renderBadge } from "./shields.ts";

/** A README's row as it is and as the command would write it. */
export type ReadmeResult = {
  /** The README's text with the generated row in place. */
  after: string;

  /** The README's text now. */
  before: string;

  /** The badge lines between the markers now, or none without markers. */
  current: string[] | undefined;

  /** The file the README's path resolves to, past any symlink. */
  realPath: string;

  /** The generated badge lines. */
  row: string[];
};

/**
 * Builds a README's row from its own `package.json` and the repo root's
 * files, and puts it in place in memory.
 *
 * @returns The README before and after.
 */
export function computeReadme({
  branch,
  path: readmePath,
  roots,
  workflow,
}: {
  /** The default branch. */
  branch: string;

  /** The README's absolute path. */
  path: string;

  /** Root facts already read, by root folder, shared across READMEs. */
  roots: Map<string, RootFacts>;

  /** The CI workflow's file name. */
  workflow: string;
}): ReadmeResult {
  const dir = path.dirname(readmePath);
  const rootDir = findRoot(dir);
  const root = roots.get(rootDir) ?? loadRoot(rootDir);

  const directory = composePath({
    dir: rootDir,
    file: path.relative(rootDir, dir).split(path.sep).join("/"),
  });

  const manifestFile = path.posix.join(directory, "package.json");

  const manifest = readManifest({
    file: manifestFile,
    path: path.join(dir, "package.json"),
  });

  const config = parseConfig({ file: manifestFile, manifest });

  roots.set(rootDir, root);

  const badges = buildRow({
    context: {
      branch,
      config,
      directory,
      manifest: root.isPnpm ? overlayPublishConfig(manifest) : manifest,
      repository: parseRepository({ file: manifestFile, manifest }),
      root,
      workflow,
    },
    set: config.set ?? (manifest.private === true ? "repo" : "package"),
  });

  const row = badges.map((badge) => renderBadge(badge));
  const before = readText({ path: readmePath });
  const placement = placeRow(before);

  return {
    after: placement.render(row),
    before,
    current: placement.current,
    realPath: realpathSync(readmePath),
    row,
  };
}
