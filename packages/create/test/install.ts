/*
 * Stands in for `pnpm install` in a new repo, with no network: each package is
 * linked from jj-kit's own install, and each of the kit's from its source.
 */

import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { EXECUTABLE } from "../src/folder.ts";

/** jj-kit's root. */
export const ROOT: string = path.join(import.meta.dirname, "../../..");

/** The `package.json` fields an install reads. */
type Manifest = {
  /** Its commands: one named after it, or each by its name. */
  bin?: Record<string, string> | string;

  /** What it runs with. */
  dependencies?: Record<string, string>;

  /** What it's built with. */
  devDependencies?: Record<string, string>;

  /** Its npm name. */
  name: string;
};

/** The prefix each of the kit's packages has, which its folder drops. */
const KIT_PREFIX = "@jjloneman/jj-kit-";

/** The environment a new repo's own scripts run in. */
export const ENV: NodeJS.ProcessEnv = {
  ...Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => !/^(?:GIT_|npm_|pnpm_|VITEST)/u.test(name)
    )
  ),
  CI: "true",
  GIT_AUTHOR_EMAIL: "ada@example.com",
  GIT_AUTHOR_NAME: "Ada",
  GIT_COMMITTER_EMAIL: "ada@example.com",
  GIT_COMMITTER_NAME: "Ada",
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",

  // The run is pnpm's to refuse, never to mend: port 9 discards what it gets.
  npm_config_registry: "http://127.0.0.1:9",
  pnpm_config_pm_on_fail: "ignore",
  pnpm_config_registry: "http://127.0.0.1:9",
  pnpm_config_verify_deps_before_run: "false",
};

/**
 * Links every package a new repo depends on.
 *
 * @param dir - The repo.
 */
export function installOffline(dir: string): void {
  const { dependencies, devDependencies } = readManifest(dir);

  for (const name of Object.keys({ ...dependencies, ...devDependencies })) {
    const isKit = name.startsWith(KIT_PREFIX);

    const source = isKit
      ? path.join(ROOT, "packages", name.slice(KIT_PREFIX.length))
      : findInstalled(name);

    const target = path.join(dir, "node_modules", name);

    mkdirSync(path.dirname(target), { recursive: true });

    if (isKit && existsSync(path.join(source, "src/index.ts"))) {
      writeStub({ name, source, target });
    } else {
      symlinkSync(source, target);
    }

    linkCommands({ dir, isKit, source });
  }
}

/**
 * Finds a package in jj-kit's own install.
 *
 * @param name - Its name.
 * @returns Its real folder.
 */
function findInstalled(name: string): string {
  const found = [ROOT, path.join(ROOT, "packages/create")]
    .map((from) => path.join(from, "node_modules", name))
    .find((folder) => existsSync(folder));

  if (found === undefined) {
    throw new Error(`jj-kit doesn't install ${name}`);
  }

  return realpathSync(found);
}

/** Writes each of a package's commands into the repo's `.bin`. */
function linkCommands({
  dir,
  isKit,
  source,
}: {
  /** The repo. */
  dir: string;

  /** Whether it's one of the kit's, whose `dist/` isn't built. */
  isKit: boolean;

  /** The package's folder. */
  source: string;
}): void {
  const { bin = {}, name } = readManifest(source);
  const commands = typeof bin === "string" ? { [name]: bin } : bin;
  const folder = path.join(dir, "node_modules/.bin");

  mkdirSync(folder, { recursive: true });

  for (const [command, file] of Object.entries(commands)) {
    const script = isKit
      ? file.replace(/^dist\/(?<base>.+)\.js$/u, "src/$<base>.ts")
      : file;

    const target = path.join(folder, command);

    writeFileSync(
      target,
      `#!/bin/sh\nexec node "${path.join(source, script)}" "$@"\n`
    );

    chmodSync(target, EXECUTABLE);
  }
}

/**
 * Reads a folder's `package.json`.
 *
 * @param dir - The folder.
 * @returns Its fields.
 */
function readManifest(dir: string): Manifest {
  return JSON.parse(
    readFileSync(path.join(dir, "package.json"), "utf8")
  ) as Manifest;
}

/**
 * Writes a package that only re-exports one of the kit's, from its source.
 *
 * - Node won't strip types under `node_modules`, so the stub is JavaScript and
 *   names the source by its real place.
 */
function writeStub({
  name,
  source,
  target,
}: {
  /** The package's name. */
  name: string;

  /** Its folder in jj-kit. */
  source: string;

  /** Where the new repo finds it. */
  target: string;
}): void {
  const entry = path.join(source, "src/index.ts");

  const hasDefault = /export default|default \}/u.test(
    readFileSync(entry, "utf8")
  );

  /**
   * Writes the re-export.
   *
   * @param from - The module's name.
   * @returns The stub's text.
   */
  function reExport(from: string): string {
    return [
      `export * from ${JSON.stringify(from)};`,
      ...(hasDefault
        ? [`export { default } from ${JSON.stringify(from)};`]
        : []),
      "",
    ].join("\n");
  }

  mkdirSync(target, { recursive: true });

  writeFileSync(
    path.join(target, "package.json"),
    JSON.stringify({
      exports: { ".": "./index.js", "./package.json": "./package.json" },
      name,
      type: "module",
      types: "./index.d.ts",
      version: "0.0.0",
    })
  );

  writeFileSync(
    path.join(target, "index.js"),
    reExport(pathToFileURL(entry).href)
  );

  writeFileSync(path.join(target, "index.d.ts"), reExport(entry));
}
