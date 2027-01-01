import { KIT_PREFIX } from "../kit-versions.ts";
import { type Tool, TOOL_VERSIONS } from "../tool-versions.ts";
import { type NewRepo, OWNER, OWNER_NAME, releaseOf } from "./repo.ts";

/** A `package.json` value, or nothing for a key this kind of repo lacks. */
type Field = boolean | number | object | string | undefined;

/** The fields a `package.json` opens with, ahead of the sorted ones. */
const FIRST_FIELDS = ["name", "version", "description"];

/** The packages a release runs: Changesets, and what it builds lines with. */
const RELEASE_PACKAGES = [
  "@changesets/cli",
  `${KIT_PREFIX}changesets-changelog`,
];

/** The tools every repo installs. */
const EVERY_TOOL: readonly Tool[] = ["@changesets/cli", "prettier"];

/** The tools a repo with code installs too. */
const CODE_TOOLS: readonly Tool[] = [
  "@types/node",
  "@vitest/coverage-v8",
  "eslint",
  "jiti",
  "typescript",
  "vitest",
];

/** The tools a package published to npm installs too. */
const NPM_TOOLS: readonly Tool[] = [
  "@arethetypeswrong/cli",
  "publint",
  "tsdown",
];

/** The Node the kit supports; see `docs/decisions/node-26-only.md`. */
const NODE_RANGE = ">=26";

/**
 * Points git at `.githooks/`, in each worktree too, as the setup guide gives
 * it.
 */
const PREPARE =
  "git config core.hooksPath .githooks; " +
  "git config extensions.worktreeConfig > /dev/null && " +
  "git config --worktree core.hooksPath .githooks || true";

/**
 * Builds the `package.json`.
 *
 * - A repo that isn't published is private to npm, and keeps what a release
 *   runs in `dependencies`, which is all its release job installs.
 *
 * - The version stays 0.0.0 until the first changeset, since the release
 *   action holds back only that one.
 *
 * @param repo - The new repo.
 * @returns The file's text.
 */
export function buildManifest(repo: NewRepo): string {
  const { answers, packageName, repoName } = repo;
  const { hasCode, isPublic, isPublished } = answers;
  const versions = listVersions(repo);
  const url = `https://github.com/${OWNER}/${repoName}`;

  const runtime = isPublished
    ? []
    : versions.filter(([name]) => RELEASE_PACKAGES.includes(name));

  const development = versions.filter((entry) => !runtime.includes(entry));

  return toJson({
    author: { name: OWNER_NAME, url: `https://github.com/${OWNER}` },
    bugs: { url: `${url}/issues` },
    dependencies: isPublished ? undefined : Object.fromEntries(runtime),
    description: `The ${repoName} repo`,
    devDependencies: Object.fromEntries(development),
    devEngines: {
      runtime: { name: "node", onFail: "error", version: NODE_RANGE },
    },
    engines: { node: NODE_RANGE },
    exports: isPublished
      ? { ".": "./dist/index.js", "./package.json": "./package.json" }
      : undefined,
    files: isPublished
      ? ["CHANGELOG.md", "dist", "src", "!src/**/*.test.ts"]
      : undefined,
    homepage: `${url}#readme`,
    "jj-kit": isPublic
      ? {
          badges: {
            coverage: hasCode ? 100 : undefined,
            prettier: isPublished ? undefined : true,
            release: isPublished ? undefined : true,
          },
        }
      : undefined,
    license: isPublic ? "MIT" : "UNLICENSED",
    name: packageName,
    packageManager: `pnpm@${TOOL_VERSIONS.pnpm}`,
    private: isPublished ? undefined : true,
    publishConfig: isPublished
      ? {
          access: "public",

          // npm signs a package's origin only when its source is public.
          provenance: isPublic ? true : undefined,
        }
      : undefined,
    repository: { type: "git", url: `git+${url}.git` },
    scripts: buildScripts(repo),
    sideEffects: isPublished ? false : undefined,
    type: "module",
    types: isPublished ? "./dist/index.d.ts" : undefined,
    version: "0.0.0",
  });
}

/**
 * Builds the scripts, `check` among them, which runs every gate.
 *
 * - It fixes and formats twice, since a statement Prettier wraps is padded only
 *   by the next lint.
 *
 * @param repo - The new repo.
 * @returns Each script, by name.
 */
function buildScripts({
  answers: { hasCode, isPublic, isPublished },
}: NewRepo): Record<string, string | undefined> {
  const check = [
    ...(hasCode ? ["lint:fix", "format", "lint:fix", "format"] : ["format"]),
    ...(isPublic ? ["badges"] : []),
    "agents:conventions",
    "agents:size",
    ...(hasCode ? ["typecheck", "test:coverage"] : []),
    ...(isPublished ? ["lint:package"] : []),
    "kit:check",
  ];

  return {
    "agents:conventions": "jj-kit-agents-conventions",
    "agents:conventions:check": "jj-kit-agents-conventions --check",
    "agents:size": "jj-kit-agents-size",
    badges: isPublic ? "jj-kit-readme-badges README.md" : undefined,
    "badges:check": isPublic
      ? "jj-kit-readme-badges --check README.md"
      : undefined,
    build: isPublished ? "tsdown" : undefined,
    changeset: "changeset",
    check: check.map((name) => `pnpm ${name}`).join(" && "),
    format: "prettier --write .",
    "format:check": "prettier --check .",
    "kit:check": `jj-kit-doctor --check${isPublic ? "" : " --private"}`,
    lint: hasCode ? "eslint . --cache --cache-strategy content" : undefined,
    "lint:fix": hasCode ? "eslint . --fix" : undefined,
    "lint:package": isPublished
      ? "pnpm build && publint && attw --pack --profile esm-only"
      : undefined,
    prepare: PREPARE,
    test: hasCode ? "vitest run" : undefined,
    "test:coverage": hasCode ? "vitest run --coverage" : undefined,
    typecheck: hasCode ? "tsc" : undefined,
  };
}

/**
 * Lists the packages the repo installs, sorted as its lint sorts them.
 *
 * @param repo - The new repo.
 * @returns Each package's name and exact version.
 */
function listVersions({
  answers: { hasCode, isPublished },
  kit,
}: NewRepo): [name: string, version: string][] {
  const tools = [
    ...EVERY_TOOL,
    ...(hasCode ? CODE_TOOLS : []),
    ...(isPublished ? NPM_TOOLS : []),
  ].map((name): [string, string] => [name, TOOL_VERSIONS[name]]);

  const pieces = [...kit.keys()]
    .filter((name) => name.startsWith(KIT_PREFIX))
    .map((name): [string, string] => [name, releaseOf({ kit, name }).version]);

  return [...tools, ...pieces].sort(([left], [right]) =>
    left.localeCompare(right, "en")
  );
}

/**
 * Writes the manifest as Prettier and the kit's lint leave it, without the
 * keys this kind of repo lacks.
 *
 * @param manifest - The fields, sorted.
 * @returns The text, which opens with {@link FIRST_FIELDS}.
 */
function toJson(manifest: Record<string, Field>): string {
  const fields = Object.entries(manifest);

  const ordered = [
    ...FIRST_FIELDS.map((name) => [name, manifest[name]]),
    ...fields.filter(([name]) => !FIRST_FIELDS.includes(name)),
  ];

  return `${JSON.stringify(Object.fromEntries(ordered), undefined, 2)}\n`;
}
