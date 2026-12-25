import { readFileSync } from "node:fs";

import { BadgeError, messageOf } from "./errors.ts";

/** The `package.json` fields the badges read. */
export type Manifest = {
  /** Runtime dependencies, by name, unchecked. */
  dependencies?: unknown;

  /** Development dependencies, by name. */
  devDependencies?: Record<string, string>;

  /** The runtimes the package supports. */
  engines?: {
    /** The Node.js range. */
    node?: string;

    /** The VS Code range, unchecked. */
    vscode?: unknown;
  };

  /** The package's entry points. */
  exports?: unknown;

  /** The kit's own settings, such as `badges`. */
  "jj-kit"?: unknown;

  /** The SPDX license expression. */
  license?: string;

  /** The npm name. */
  name?: string;

  /** okf-tools' settings, such as `bundles`. */
  okf?: { bundles?: unknown };

  /** Runtime dependencies an install may skip, by name, unchecked. */
  optionalDependencies?: unknown;

  /** The package manager and version corepack pins, such as `pnpm@12.0.0`. */
  packageManager?: string;

  /** Peer dependencies, by name. */
  peerDependencies?: Record<string, string>;

  /** Each peer's options, such as `optional`. */
  peerDependenciesMeta?: Record<string, { optional?: boolean }>;

  /** Whether the package is kept off npm. */
  private?: boolean;

  /** Fields pnpm swaps in when it packs the package. */
  publishConfig?: Record<string, unknown>;

  /** Where the source lives. */
  repository?: { directory?: string; type?: string; url?: string } | string;

  /** The entry point's declarations. */
  types?: string;
};

/** A GitHub repository, as its URLs name it. */
export type Repository = {
  /** The repository's name. */
  name: string;

  /** The user or organization that owns it. */
  owner: string;
};

/** The `publishConfig` fields `pnpm pack` swaps in for the manifest's own. */
const OVERLAID_FIELDS = [
  "bin",
  "exports",
  "main",
  "module",
  "types",
  "typings",
] as const;

/** The start of a GitHub HTTPS URL, with npm's optional `git+`. */
const GITHUB_ORIGIN = String.raw`^(?:git\+)?https://github\.com/`;

/** The owner and repository's names, the repository's without `.git`. */
const GITHUB_PATH = String.raw`(?<owner>[\w.-]+)/(?<name>[\w.-]+?)(?:\.git)?/?$`;

/** A GitHub URL in `repository`, with an optional `git+` and `.git`. */
const GITHUB_URL = new RegExp(`${GITHUB_ORIGIN}${GITHUB_PATH}`, "u");

/**
 * Lays `publishConfig`'s entry-point fields over the manifest's, as
 * `pnpm pack` does, so a package that points `exports` at `src/` is read as
 * it ships.
 *
 * @param manifest - The manifest as written.
 * @returns The manifest as it would be packed.
 */
export function overlayPublishConfig(manifest: Manifest): Manifest {
  const publishConfig = manifest.publishConfig ?? {};

  const overlay = Object.fromEntries(
    OVERLAID_FIELDS.filter((field) => field in publishConfig).map((field) => [
      field,
      publishConfig[field],
    ])
  );

  return { ...manifest, ...overlay };
}

/**
 * Parses a `package.json`'s text.
 *
 * @returns The manifest.
 * @throws {@link BadgeError} When it isn't a JSON object.
 */
export function parseManifest({
  file,
  text,
}: {
  /** The path to name in a message. */
  file: string;

  /** The file's text. */
  text: string;
}): Manifest {
  let parsed: unknown;

  try {
    parsed = JSON.parse(text);
  } catch (error: unknown) {
    throw new BadgeError(`${file}: isn't valid JSON (${messageOf(error)})`);
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new BadgeError(`${file}: isn't a JSON object`);
  }

  return parsed;
}

/**
 * Reads the GitHub repository from `repository`, as a string or an object.
 *
 * @returns The owner and name.
 * @throws {@link BadgeError} When it's missing or isn't a GitHub HTTPS URL.
 */
export function parseRepository({
  file,
  manifest,
}: {
  /** The manifest's path, for the message. */
  file: string;

  /** The manifest. */
  manifest: Manifest;
}): Repository {
  const { repository } = manifest;
  const url = typeof repository === "string" ? repository : repository?.url;
  const groups = url === undefined ? undefined : GITHUB_URL.exec(url)?.groups;

  if (groups?.owner === undefined || groups.name === undefined) {
    throw new BadgeError(
      `${file}: "repository" must be a GitHub URL, such as ` +
        `"git+https://github.com/<owner>/<repo>.git"`
    );
  }

  return { name: groups.name, owner: groups.owner };
}

/**
 * Reads and parses a `package.json`.
 *
 * @returns The manifest.
 * @throws {@link BadgeError} When it can't be read or isn't a JSON object.
 */
export function readManifest({
  file,
  path,
}: {
  /** The path to name in a message. */
  file: string;

  /** The path to read. */
  path: string;
}): Manifest {
  return parseManifest({ file, text: readText({ file, path }) });
}

/**
 * Reads a text file.
 *
 * @returns Its contents.
 * @throws {@link BadgeError} When it can't be read.
 */
export function readText({
  file,
  path,
}: {
  /** The path to name in a message, or none when the caller names it. */
  file?: string;

  /** The path to read. */
  path: string;
}): string {
  try {
    return readFileSync(path, "utf8");
  } catch (error: unknown) {
    throw new BadgeError(
      `${file === undefined ? "" : `${file}: `}can't be read (${messageOf(error)})`
    );
  }
}
