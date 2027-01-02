import { existsSync } from "node:fs";
import path from "node:path";

import { messageOf } from "./errors.ts";
import { HOOKS, HOOKS_PACKAGE } from "./hooks.ts";
import { findFiles, readText, type Repo, toSettings } from "./repo.ts";

/** One thing the kit ships, and how to judge it in a repo. */
export type Piece = {
  /** Its section in `consuming.md`, as GitHub's anchor. */
  anchor: string;

  /** The package it must be installed in the same field as. */
  beside?: string;

  /**
   * Why the repo has no use for it, if it doesn't, beyond what every package
   * needs, a `package.json`.
   */
  findReason: (repo: Repo) => string | undefined;

  /** The repo's own files the piece may replace. */
  findReplaceable?: (repo: Repo) => string[];

  /** Whether it works in public repos only. */
  isPublicOnly?: boolean;

  /** What the kit ships it as. */
  kind: "action" | "package" | "workflow";

  /** Another piece must be at least this version first, where it's used. */
  minimums?: {
    /** The other piece's npm name. */
    name: string;

    /** The first version of it that works. */
    version: string;
  }[];

  /** The name its releases are tagged with. */
  name: string;

  /** The name it was published under before. */
  oldName?: string;

  /** The packages its setup installs beside it, as `pnpm add` takes them. */
  peers?: string[];

  /** Another package that brings it along. */
  via?: string;
};

/** The setup of every piece, on the kit's default branch. */
export const DOCS_URL =
  "https://github.com/jjloneman/jj-kit/blob/main/docs/references/consuming.md";

/** Changesets' config, which a repo that uses it keeps here. */
const CHANGESETS_CONFIG = ".changeset/config.json";

/**
 * The TypeScript the kit allows; pnpm saves `6.0` as a range, `6.0.x` exact.
 */
const TYPESCRIPT = "typescript@6.0.x";

/** Every piece the kit ships, by kind and then name. */
export const PIECES: readonly Piece[] = [
  {
    anchor: "create-jj-kit",
    findReason: () => "starts a new repo, so an existing one never needs it",
    kind: "package",
    name: "@jjloneman/create-jj-kit",
  },
  {
    anchor: "jj-kit-agents-conventions",

    // With no AGENTS.md too, which is where a repo's agents miss them most.
    findReason: () => undefined,
    kind: "package",
    name: "@jjloneman/jj-kit-agents-conventions",
  },
  {
    anchor: "jj-kit-agents-size",
    findReason: (repo) =>
      has({ file: "AGENTS.md", repo }) ? undefined : "no AGENTS.md",
    findReplaceable: ({ dir }) =>
      findFiles({
        dir,
        patterns: ["{.github/scripts,scripts}/check-agents-size*"],
      }),
    kind: "package",
    name: "@jjloneman/jj-kit-agents-size",
  },
  {
    anchor: "jj-kit-changesets-changelog",

    // A release job with `install: root` installs only `dependencies`.
    beside: "@changesets/cli",
    findReason: needsChangesets,
    findReplaceable: findChangelogScript,
    kind: "package",
    name: "@jjloneman/jj-kit-changesets-changelog",
    oldName: "@jjloneman/kit-changesets-changelog",
    peers: ["@changesets/cli"],
  },
  {
    anchor: "jj-kit-eslint-config",
    findReason: (repo) =>
      usesTypeScript(repo) || repo.dependencies.has("eslint")
        ? undefined
        : "no ESLint or TypeScript",
    findReplaceable: (repo) => [
      ...findUnlinked({
        marker: "jj-kit-eslint-",
        patterns: ["{.eslintrc*,eslint.config.*}"],
        repo,
      }),
      ...findFiles({
        dir: repo.dir,
        patterns: ["eslint-rules/{no-dotted-jsdoc-param,pinned-uses}.*"],
      }),
    ],
    kind: "package",
    name: "@jjloneman/jj-kit-eslint-config",
    peers: ["eslint", "jiti", TYPESCRIPT],
  },
  {
    anchor: "jj-kit-eslint-plugin",
    findReason: () => "comes with @jjloneman/jj-kit-eslint-config",
    kind: "package",
    name: "@jjloneman/jj-kit-eslint-plugin",
    via: "@jjloneman/jj-kit-eslint-config",
  },
  {
    anchor: "jj-kit-git-hooks",
    findReason: () => undefined,
    findReplaceable: (repo) =>
      HOOKS.flatMap(({ command, file }) =>
        findUnlinked({ marker: command, patterns: [file], repo })
      ),
    kind: "package",
    name: HOOKS_PACKAGE,
    peers: ["prettier"],
  },
  {
    anchor: "jj-kit-prettier-config",
    findReason: () => undefined,
    findReplaceable: (repo) =>
      findUnlinked({
        marker: "jj-kit-prettier-config",
        patterns: ["{.prettierrc*,prettier.config.*}"],
        repo,
      }),
    kind: "package",
    name: "@jjloneman/jj-kit-prettier-config",
    peers: ["prettier"],
  },
  {
    anchor: "jj-kit-readme-badges",
    findReason: (repo) =>
      has({ file: "README.md", repo }) ? undefined : "no README.md",
    isPublicOnly: true,
    kind: "package",
    name: "@jjloneman/jj-kit-readme-badges",
  },
  {
    anchor: "jj-kit-tsconfig",
    findReason: (repo) => (usesTypeScript(repo) ? undefined : "no TypeScript"),
    findReplaceable: (repo) =>
      findUnlinked({
        marker: "jj-kit-tsconfig",
        patterns: ["tsconfig.json"],
        repo,
      }),
    kind: "package",
    name: "@jjloneman/jj-kit-tsconfig",
    peers: ["@types/node", TYPESCRIPT],
  },
  {
    anchor: "jj-kit-vitest-config",
    findReason: (repo) =>
      repo.dependencies.has("vitest") ? undefined : "no Vitest",
    findReplaceable: (repo) =>
      findUnlinked({
        marker: "jj-kit-vitest-config",
        patterns: ["vitest.config.*"],
        repo,
      }),
    kind: "package",
    name: "@jjloneman/jj-kit-vitest-config",
    peers: ["@vitest/coverage-v8", "vitest"],
  },
  {
    anchor: "jj-kit-zsh-lint",
    findReason: (repo) =>
      usesZsh(repo) ? undefined : "no zsh files outside dot folders",
    findReplaceable: ({ dir }) =>
      findFiles({ dir, patterns: ["scripts/lint.zsh"] }),
    kind: "package",
    name: "@jjloneman/jj-kit-zsh-lint",
  },
  {
    anchor: "owner-approval",
    findReason: needsChangesets,
    kind: "action",
    name: "owner-approval",
  },
  {
    anchor: "pack-release-and-version-or-release",
    findReason: needsChangesets,
    findReplaceable: (repo) => findSteps({ action: "changesets/action", repo }),
    kind: "action",
    name: "pack-release",
  },
  {
    anchor: "pr-title",
    findReason: needsManifest,
    kind: "action",
    name: "pr-title",
  },
  {
    anchor: "require-changeset",
    findReason: needsChangesets,
    kind: "action",
    name: "require-changeset",
  },
  {
    anchor: "setup",
    findReason: needsManifest,
    findReplaceable: ({ dir }) =>
      findFiles({ dir, patterns: [".github/actions/setup/action.{yaml,yml}"] }),
    kind: "action",
    name: "setup",
  },
  {
    anchor: "pack-release-and-version-or-release",
    findReason: needsChangesets,
    findReplaceable: (repo) => findSteps({ action: "changesets/action", repo }),
    kind: "action",
    name: "version-or-release",
  },
  {
    anchor: "scorecard",
    findReason: () => undefined,
    findReplaceable: (repo) =>
      findSteps({ action: "ossf/scorecard-action", repo }),
    isPublicOnly: true,
    kind: "workflow",

    // The first versions whose `jj-kit/pinned-uses` passes the caller's pin.
    minimums: [
      { name: "@jjloneman/jj-kit-eslint-config", version: "0.3.1" },
      { name: "@jjloneman/jj-kit-eslint-plugin", version: "0.4.0" },
    ],
    name: "scorecard",
  },
];

/**
 * Says why a piece for a Node repo doesn't apply.
 *
 * @param repo - The repo.
 * @returns The reason, or nothing when the root has a `package.json`.
 */
export function needsManifest(repo: Repo): string | undefined {
  return repo.hasManifest ? undefined : "no package.json";
}

/**
 * Finds the script `.changeset/config.json` builds changelogs with, when it's
 * a file rather than a package.
 *
 * @param repo - The repo.
 * @returns The script's path from the root, or none.
 */
function findChangelogScript({ dir, problems }: Repo): string[] {
  const text = existsSync(path.join(dir, CHANGESETS_CONFIG))
    ? readText({ dir, file: CHANGESETS_CONFIG, problems })
    : undefined;

  if (text === undefined) {
    return [];
  }

  try {
    const { changelog } = toSettings(JSON.parse(text));
    const script: unknown = Array.isArray(changelog) ? changelog[0] : changelog;

    return typeof script === "string" && script.startsWith(".")
      ? [path.posix.join(path.posix.dirname(CHANGESETS_CONFIG), script)]
      : [];
  } catch (error: unknown) {
    problems.push(
      `${CHANGESETS_CONFIG}: can't be parsed (${messageOf(error)})`
    );

    return [];
  }
}

/**
 * Finds each step that runs another publisher's action.
 *
 * @returns Each step's file and line, such as `.github/workflows/ci.yml:12`.
 */
function findSteps({
  action,
  repo,
}: {
  /** The action's `<owner>/<repo>`. */
  action: string;

  /** The repo. */
  repo: Repo;
}): string[] {
  return repo.uses
    .filter(({ value }) =>
      [`${action}@`, `${action}/`].some((start) => value.startsWith(start))
    )
    .map(({ file, line }) => `${file}:${String(line)}`);
}

/**
 * Finds the repo's own config files that don't name the kit's package.
 *
 * @returns Their paths from the root.
 */
function findUnlinked({
  marker,
  patterns,
  repo: { dir, problems },
}: {
  /** Text a file that uses the kit holds. */
  marker: string;

  /** The config's globs. */
  patterns: string[];

  /** The repo. */
  repo: Repo;
}): string[] {
  return findFiles({ dir, patterns }).filter(
    (file) => readText({ dir, file, problems })?.includes(marker) === false
  );
}

/**
 * Says whether the root holds a file.
 *
 * @returns Whether it does.
 */
function has({
  file,
  repo,
}: {
  /** The file's path from the root. */
  file: string;

  /** The repo. */
  repo: Repo;
}): boolean {
  return existsSync(path.join(repo.dir, file));
}

/**
 * Says why a piece that works with Changesets doesn't apply.
 *
 * @param repo - The repo.
 * @returns The reason, or nothing when the repo uses Changesets.
 */
function needsChangesets(repo: Repo): string | undefined {
  return has({ file: CHANGESETS_CONFIG, repo })
    ? undefined
    : `needs Changesets: no ${CHANGESETS_CONFIG}`;
}

/**
 * Says whether the repo holds TypeScript.
 *
 * @param repo - The repo.
 * @returns Whether it depends on TypeScript or has a `tsconfig.json`.
 */
function usesTypeScript(repo: Repo): boolean {
  return (
    repo.dependencies.has("typescript") || has({ file: "tsconfig.json", repo })
  );
}

/**
 * Says whether the repo holds zsh, by its files' names.
 *
 * - The linter also finds a script by its first line, which this doesn't read,
 *   so a repo whose only zsh has no extension reads as holding none.
 *
 * - {@link findFiles} skips a folder whose name starts with a dot, so zsh only
 *   in one, such as `.githooks/`, isn't seen, and the reason says so.
 *
 * @param repo - The repo.
 * @returns Whether it has a `.zsh` file, a theme or a startup file.
 */
function usesZsh({ dir }: Repo): boolean {
  const patterns = [
    "**/*.{zsh,zsh-theme}",
    "**/{.,}z{login,logout,profile,shenv,shrc}",
  ];

  return findFiles({ dir, patterns }).length > 0;
}
