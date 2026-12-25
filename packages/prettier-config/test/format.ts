/*
 * Formats fabricated files the way a consumer's Prettier run would: from a
 * scratch folder whose own `prettier.config.ts` loads this package's source.
 *
 * - Going through the config file, not `format()` with the config object,
 *   is what applies `overrides`, which only `resolveConfig` matches.
 */

import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { format, getFileInfo, type Options, resolveConfig } from "prettier";

/** The package's `src/`, which the scratch configs import. */
const SOURCE_DIR: string = path.resolve(import.meta.dirname, "../src");

/** One scratch folder holding a `prettier.config.ts`. */
export type Scratch = {
  /**
   * Formats `text` as the file at `filePath` would be.
   *
   * @returns Prettier's output.
   */
  format: (options: {
    /** The file's path, relative to the scratch folder. */
    filePath: string;

    /** The file's contents. */
    text: string;
  }) => Promise<string>;

  /**
   * Infers the parser Prettier would pick for the file at `filePath`, holding
   * `text`, as `prettier --file-info` does.
   *
   * @returns the parser's name, or `null` when Prettier would skip the file.
   */
  inferParser: (options: {
    /** The file's path, relative to the scratch folder. */
    filePath: string;

    /** The file's contents, which a shebang can decide the parser from. */
    text: string;
  }) => Promise<null | string>;

  /** Removes the scratch folder. */
  remove: () => void;
};

/**
 * Creates a scratch folder whose `prettier.config.ts` holds `configSource`.
 *
 * @param configSource - the config's source, where `{{src}}` stands for the
 *   URL of this package's `src/` folder.
 * @returns the folder's helpers.
 */
export function createScratch(configSource: string): Scratch {
  const root = realpathSync(
    mkdtempSync(path.join(tmpdir(), "jj-kit-prettier-config-"))
  );

  const sourceUrl = pathToFileURL(SOURCE_DIR).href;

  writeFileSync(
    path.join(root, "prettier.config.ts"),
    configSource.replaceAll("{{src}}", sourceUrl)
  );

  return {
    format: async ({ filePath, text }) => {
      const { absolutePath, options } = await writeScratchFile({
        filePath,
        root,
        text,
      });

      return format(text, { ...options, filepath: absolutePath });
    },
    inferParser: async ({ filePath, text }) => {
      const { absolutePath, options } = await writeScratchFile({
        filePath,
        root,
        text,
      });

      const { inferredParser } = await getFileInfo(absolutePath, {
        plugins: options?.plugins ?? [],
      });

      return inferredParser;
    },
    remove: () => {
      rmSync(root, { force: true, recursive: true });
    },
  };
}

/**
 * Writes a fabricated file into a scratch folder and resolves its config.
 *
 * @returns the file's absolute path and the options its config resolves to.
 */
async function writeScratchFile({
  filePath,
  root,
  text,
}: {
  /** The file's path, relative to `root`. */
  filePath: string;

  /** The scratch folder. */
  root: string;

  /** The file's contents. */
  text: string;
}): Promise<{
  /** The file's absolute path. */
  absolutePath: string;

  /** The options the scratch folder's config resolves to for the file. */
  options: null | Options;
}> {
  const absolutePath = path.join(root, filePath);
  mkdirSync(path.dirname(absolutePath), { recursive: true });
  writeFileSync(absolutePath, text);
  const options = await resolveConfig(absolutePath, { editorconfig: false });

  return { absolutePath, options };
}
