import { existsSync, globSync, readFileSync } from "node:fs";
import path from "node:path";
import { parse } from "yaml";

import { DoctorError, messageOf } from "./errors.ts";
import { parseUses, type Use } from "./uses.ts";

/** One place a `package.json` depends on a package. */
export type Dependency = {
  /** The file that holds the version, from the repo's root. */
  file: string;

  /** Whether it's a dev dependency, which a production install leaves out. */
  isDev: boolean;

  /** Whether the root `package.json` has it, not a workspace member's. */
  isRoot: boolean;

  /** The range as written, or the catalog's when it names one. */
  spec: string;
};

/** What the command reads from a repo. */
export type Repo = {
  /** Every dependency, by package name, from each workspace `package.json`. */
  dependencies: ReadonlyMap<string, Dependency[]>;

  /** The root folder's absolute path. */
  dir: string;

  /** Whether the root has a `package.json`. */
  hasManifest: boolean;

  /** Whether pnpm sees packages besides the root, by `pnpm-workspace.yaml`. */
  isWorkspace: boolean;

  /** Each workspace `package.json`, by its path from the root, root first. */
  manifests: ReadonlyMap<string, Settings>;

  /** The root package's name, if it has one. */
  name: string | undefined;

  /** Each file that can't be read, and why; a check adds to it as it reads. */
  problems: string[];

  /** Every `uses:` in the repo's workflows and actions. */
  uses: Use[];

  /** `pnpm-workspace.yaml`'s settings, empty without the file. */
  workspace: Settings;
};

/** A parsed JSON or YAML object, whose values are unchecked. */
export type Settings = Record<string, unknown>;

/** The `package.json` fields that install a package. */
export const DEPENDENCY_FIELDS = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
] as const;

/** A dependency installed under another name, such as `npm:@a/b@1.0.0`. */
const NPM_ALIAS = /^npm:(?<name>@?[^@]+)@(?<spec>.+)$/u;

/** The protocol that takes a version from `pnpm-workspace.yaml`. */
const CATALOG = "catalog:";

/** pnpm's workspace file, which holds the catalogs. */
const WORKSPACE_FILE = "pnpm-workspace.yaml";

/**
 * Where a `uses:` can be, most of the places the kit's Renovate preset looks.
 *
 * - `**` skips a folder whose name starts with a dot, so a worktree under one
 *   is never read as part of the repo.
 *
 * - That also skips what the preset reads and GitHub doesn't run, such as a
 *   nested project's own `.github/workflows/`.
 */
const USES_GLOBS = [
  ".github/{actions,workflows}/**/*.{yaml,yml}",
  "**/action.{yaml,yml}",
  "**/workflow-templates/**/*.{yaml,yml}",
];

/**
 * Finds files by glob, leaving out `node_modules`.
 *
 * @returns Their paths from the root, sorted, with `/` between folders.
 */
export function findFiles({
  dir,
  patterns,
}: {
  /** The root folder. */
  dir: string;

  /** The globs, relative to the root. */
  patterns: string[];
}): string[] {
  const files = globSync(patterns, {
    cwd: dir,
    exclude: (name) => path.basename(name) === "node_modules",
  });

  return [
    ...new Set(files.map((file) => file.replaceAll(path.sep, "/"))),
  ].sort();
}

/**
 * Finds the repo's root: the nearest folder, from `dir` up, holding `.git`, or
 * with none the nearest holding `pnpm-workspace.yaml`.
 *
 * - `.git` is a file in a worktree, so any entry by that name counts.
 *
 * @param dir - The folder to start from.
 * @returns The root's absolute path.
 * @throws {@link DoctorError} When no folder up to the filesystem's root has
 *   either.
 */
export function findRoot(dir: string): string {
  const folders: string[] = [];

  for (
    let current = path.resolve(dir);
    current !== folders.at(-1);
    current = path.dirname(current)
  ) {
    folders.push(current);
  }

  const root =
    folders.find((folder) => existsSync(path.join(folder, ".git"))) ??
    folders.find((folder) => existsSync(path.join(folder, WORKSPACE_FILE)));

  if (root === undefined) {
    throw new DoctorError(
      `no folder from here up holds .git or ${WORKSPACE_FILE}, so the repo's ` +
        `root is unknown`
    );
  }

  return root;
}

/**
 * Says whether a parsed value is an object, not a list or `null`.
 *
 * @param value - The parsed value.
 * @returns Whether it is.
 */
export function isSettings(value: unknown): value is Settings {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Reads what the checks need from a repo.
 *
 * @param dir - The root's absolute path.
 * @returns The repo's facts.
 * @throws {@link DoctorError} When a `package.json` or `pnpm-workspace.yaml`
 *   can't be read, since every package's state would be a guess.
 */
export function loadRepo(dir: string): Repo {
  const hasManifest = existsSync(path.join(dir, "package.json"));
  const root = hasManifest ? readSettings({ dir, file: "package.json" }) : {};
  const hasWorkspaceFile = existsSync(path.join(dir, WORKSPACE_FILE));

  const workspace = hasWorkspaceFile
    ? readSettings({ dir, file: WORKSPACE_FILE })
    : {};

  const members = findMembers({ dir, root, workspace });
  const dependencies = new Map<string, Dependency[]>();
  const manifests = new Map<string, Settings>();

  for (const file of members) {
    const manifest =
      file === "package.json" ? root : readSettings({ dir, file });

    manifests.set(file, manifest);

    for (const [name, dependency] of listDependencies({
      file,
      manifest,
      workspace,
    })) {
      dependencies.set(name, [...(dependencies.get(name) ?? []), dependency]);
    }
  }

  const problems: string[] = [];

  return {
    dependencies,
    dir,
    hasManifest,
    isWorkspace:
      hasWorkspaceFile && members.some((file) => file !== "package.json"),
    manifests,
    name: typeof root.name === "string" ? root.name : undefined,
    problems,
    uses: loadUses({ dir, problems }),
    workspace,
  };
}

/**
 * Reads a text file, without a byte order mark.
 *
 * @returns Its text, or nothing when it can't be read, which is added to
 *   `problems`.
 */
export function readText({
  dir,
  file,
  problems,
}: {
  /** The root folder. */
  dir: string;

  /** The file's path from the root. */
  file: string;

  /** Where to say the file can't be read. */
  problems: string[];
}): string | undefined {
  try {
    return new TextDecoder().decode(readFileSync(path.join(dir, file)));
  } catch (error: unknown) {
    problems.push(`${file}: can't be read (${messageOf(error)})`);

    return undefined;
  }
}

/**
 * Reads a value as an object.
 *
 * @param value - The parsed value.
 * @returns The object, or an empty one for anything else.
 */
export function toSettings(value: unknown): Settings {
  return isSettings(value) ? value : {};
}

/**
 * Reads a value as a list of text.
 *
 * @param value - The parsed value.
 * @returns Its text items, or none when it isn't a list.
 */
export function toStrings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

/**
 * Finds each workspace package's `package.json`, the root's first.
 *
 * @returns Their paths from the root.
 */
function findMembers({
  dir,
  root,
  workspace,
}: {
  /** The root folder. */
  dir: string;

  /** The root `package.json`. */
  root: Settings;

  /** `pnpm-workspace.yaml`'s settings. */
  workspace: Settings;
}): string[] {
  const { workspaces } = root;

  const patterns = [
    workspace.packages,
    workspaces,
    toSettings(workspaces).packages,
  ].flatMap((list) => toStrings(list));

  /**
   * Finds the manifests of the packages some globs match.
   *
   * @param globs - the globs, each with or without its `!`.
   * @returns the manifests' paths.
   */
  function toManifests(globs: string[]): string[] {
    return findFiles({
      dir,
      patterns: globs.map((glob) =>
        path.posix.join(glob.replace(/^!/u, ""), "package.json")
      ),
    });
  }

  const left = new Set(
    toManifests(patterns.filter((glob) => glob.startsWith("!")))
  );

  const found = toManifests(patterns.filter((glob) => !glob.startsWith("!")));

  return [
    ...new Set([
      ...(existsSync(path.join(dir, "package.json")) ? ["package.json"] : []),
      ...found.filter((file) => !left.has(file)),
    ]),
  ];
}

/**
 * Lists a `package.json`'s dependencies, each under the name it's published
 * as.
 *
 * @returns Each package's name and where its version is.
 */
function listDependencies({
  file,
  manifest,
  workspace,
}: {
  /** The manifest's path from the root. */
  file: string;

  /** The manifest. */
  manifest: Settings;

  /** `pnpm-workspace.yaml`'s settings, which hold the catalogs. */
  workspace: Settings;
}): [string, Dependency][] {
  return DEPENDENCY_FIELDS.flatMap((field) =>
    Object.entries(toSettings(manifest[field])).map(
      ([key, value]): [string, Dependency] => {
        const written = String(value);
        const isCatalog = written.startsWith(CATALOG);

        const spec = isCatalog
          ? readCatalog({
              catalog: written.slice(CATALOG.length),
              name: key,
              workspace,
            })
          : written;

        const alias = NPM_ALIAS.exec(spec)?.groups;

        return [
          alias?.name ?? key,
          {
            file: isCatalog ? WORKSPACE_FILE : file,
            isDev: field === "devDependencies",
            isRoot: file === "package.json",
            spec: alias?.spec ?? spec,
          },
        ];
      }
    )
  );
}

/**
 * Reads every `uses:` in the repo's workflows and actions.
 *
 * @returns Each `uses:`, by file and line.
 */
function loadUses({
  dir,
  problems,
}: {
  /** The root folder. */
  dir: string;

  /** Where to name a file that can't be read. */
  problems: string[];
}): Use[] {
  return findFiles({ dir, patterns: USES_GLOBS }).flatMap((file) => {
    const text = readText({ dir, file, problems });
    const uses = text === undefined ? [] : parseUses({ file, text });

    if (typeof uses === "string") {
      problems.push(`${file}: isn't valid YAML, so it's skipped (${uses})`);

      return [];
    }

    return uses;
  });
}

/**
 * Looks a package up in one of `pnpm-workspace.yaml`'s catalogs.
 *
 * @returns Its version, or `catalog:` when the catalog doesn't list it.
 */
function readCatalog({
  catalog,
  name,
  workspace,
}: {
  /** The catalog's name, empty or `default` for the default one. */
  catalog: string;

  /** The package's name. */
  name: string;

  /** `pnpm-workspace.yaml`'s settings. */
  workspace: Settings;
}): string {
  const catalogs = toSettings(workspace.catalogs);

  const entries =
    catalog === "" || catalog === "default"
      ? { ...toSettings(catalogs.default), ...toSettings(workspace.catalog) }
      : toSettings(catalogs[catalog]);

  const spec = entries[name];

  return typeof spec === "string" ? spec : CATALOG;
}

/**
 * Reads a JSON or YAML file that must hold an object.
 *
 * - JSON is read as JSON, so the YAML parser's looser reading never accepts a
 *   `package.json` npm would refuse.
 *
 * @returns The object; an empty YAML file reads as an empty one.
 * @throws {@link DoctorError} When it can't be read or holds something else.
 */
function readSettings({
  dir,
  file,
}: {
  /** The root folder. */
  dir: string;

  /** The file's path from the root. */
  file: string;
}): Settings {
  const problems: string[] = [];
  const text = readText({ dir, file, problems });

  if (text === undefined) {
    throw new DoctorError(problems.join("\n"));
  }

  let parsed: unknown;

  try {
    parsed = file.endsWith(".json") ? JSON.parse(text) : (parse(text) ?? {});
  } catch (error: unknown) {
    throw new DoctorError(`${file}: can't be parsed (${messageOf(error)})`);
  }

  if (!isSettings(parsed)) {
    throw new DoctorError(`${file}: doesn't hold an object`);
  }

  return parsed;
}
