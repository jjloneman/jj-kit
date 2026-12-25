import { existsSync } from "node:fs";
import path from "node:path";

import type { BadgesConfig, BadgeSet } from "./config.ts";

import { readBundles } from "./bundles.ts";
import { isObject } from "./checks.ts";
import { BadgeError } from "./errors.ts";
import { type Manifest, readText, type Repository } from "./manifest.ts";
import { describePeer } from "./peers.ts";
import { composePath, type RootFacts, toLf } from "./repo.ts";
import {
  type Badge,
  encodeParentheses,
  encodeQuery,
  isLastCommitBranch,
  isLastCommitPath,
  jsonImage,
  logo,
  regexImage,
  shieldsImage,
  staticImage,
} from "./shields.ts";

/** What every badge definition reads. */
export type BadgeContext = {
  /** The default branch, which the CI status and file links read. */
  branch: string;

  /** The README's `jj-kit.badges` settings. */
  config: BadgesConfig;

  /** The README's folder, relative to the root, with `/`; empty at the root. */
  directory: string;

  /** The README's own manifest, as `pnpm pack` would ship it. */
  manifest: Manifest;

  /** The GitHub repository. */
  repository: Repository;

  /** The repo root's facts. */
  root: RootFacts;

  /** The CI workflow's file name, under `.github/workflows/`. */
  workflow: string;
};

/** A badge definition: its badges, or none when it can't apply. */
type Definition = (context: BadgeContext) => Badge[];

/** A regex badge's source, read locally to check the pattern matches. */
type RegexSource = {
  /** How to write the file so the pattern reads it, for the message. */
  advice: string;

  /** The value the pattern must capture, from the parsed file. */
  expected: string;

  /** The file's path from the root, as its raw URL and messages name it. */
  file: string;

  /** The pattern shields.io runs. */
  search: string;

  /** The file's text, with LF line endings. */
  text: string;
};

/** A tool whose version the root pins, by its npm name. */
type VersionedTool = "prettier" | "typescript";

/** The `pnpm` badges' pattern: `packageManager`'s `MAJOR.MINOR.PATCH`. */
const PNPM_SEARCH = String.raw`"packageManager": "pnpm@([0-9]+\.[0-9]+\.[0-9]+)`;

/** The `okf` badge's label, unless `jj-kit.badges.okfLabel` gives one. */
const OKF_LABEL = "📚 OKF";

/** The `okf` badge's pattern: the bundle's `okf_version`. */
const OKF_SEARCH = 'okf_version: "(.*)"';

/** The `provenance` badge's pattern: a SLSA provenance attestation. */
const PROVENANCE_SEARCH = String.raw`"predicateType":"https://slsa\.dev/provenance/v[0-9]+"`;

/** A tool's `MAJOR.MINOR.PATCH`, captured, in the version badges' patterns. */
const VERSION_SEARCH = String.raw`([0-9]+\.[0-9]+\.[0-9]+)`;

/** The advice for a pattern that misreads a version. */
const PLAIN_VERSION = "write it as a plain MAJOR.MINOR.PATCH";

/** The `types` badge's pattern: a `types` key naming a declaration file. */
const TYPES_SEARCH = String.raw`"types":"[^"]+\.d\.[cm]?ts"`;

/** A declaration file's name, as the `types` badge's pattern reads it. */
const DECLARATION_FILE = /\.d\.[cm]?ts$/u;

/**
 * A label's leading emoji and spaces, which the sort skips.
 *
 * - `RGI_Emoji` matches an emoji of several code points whole, such as a flag
 *   or one with a skin tone; the rest covers one written without its U+FE0F.
 */
const LEADING_EMOJI =
  /^(?:\p{RGI_Emoji}|[\p{Extended_Pictographic}\u{FE0F}\s])+/v;

/** A folder path's trailing slashes. */
const TRAILING_SLASH = /\/+$/u;

/** The manifest beside a README, and at the root. */
const MANIFEST_FILE = "package.json";

/** The license file both `license` badges link to. */
const LICENSE_FILE = "LICENSE";

/** pnpm's workspace file, which holds the catalog. */
const WORKSPACE_FILE = "pnpm-workspace.yaml";

/** The CodeQL workflow the `CodeQL` badge needs. */
const CODEQL_WORKFLOW = "codeql.yml";

/** The OpenSSF Scorecard workflow the `OpenSSF Scorecard` badge needs. */
const SCORECARD_WORKFLOW = "scorecard.yml";

/** Node.js's site, which both `node` badges link to. */
const NODE_SITE = "https://nodejs.org/";

/** pnpm's site, which both `pnpm` badges link to. */
const PNPM_SITE = "https://pnpm.io/";

/**
 * The badges of a published package's README, sorted by label.
 *
 * - The custom ones come last, so the kit's own goes first when two share a
 *   label.
 */
const PACKAGE_SET: readonly Definition[] = [
  ciPackageBadge,
  codeqlBadge,
  coverageBadge,
  dependenciesPackageBadge,
  downloadsBadge,
  githubBadge,
  lastCommitBadge,
  lastUpdatedBadge,
  licensePackageBadge,
  nodePackageBadge,
  npmBadge,
  okfBadge,
  peerBadges,
  pnpmPackageBadge,
  prettierBadge,
  provenanceBadge,
  releaseBadge,
  scorecardPackageBadge,
  starsBadge,
  typesBadge,
  typescriptPackageBadge,
  unpackedSizeBadge,
  vscodeBadge,
  customBadges,
];

/** The badges of a repo's README, in this fixed order. */
const REPO_SET: readonly Definition[] = [
  ciRepoBadge,
  codeqlBadge,
  licenseRepoBadge,
  scorecardBadge,
  releaseBadge,
  starsBadge,
  lastCommitBadge,
  dependenciesRepoBadge,
  nodeRepoBadge,
  pnpmRepoBadge,
  typescriptBadge,
  vscodeBadge,
  lintBadge,
  prettierBadge,
  testsBadge,
  customBadges,
];

/**
 * Builds a README's badge row.
 *
 * @returns The badges, sorted by label for the `package` set, in the fixed
 *   order for `repo`.
 */
export function buildRow({
  context,
  set,
}: {
  /** What the definitions read. */
  context: BadgeContext;

  /** Which set the README takes. */
  set: BadgeSet;
}): Badge[] {
  if (set === "repo") {
    return REPO_SET.flatMap((definition) => definition(context));
  }

  return sortByLabel(PACKAGE_SET.flatMap((definition) => definition(context)));
}

/**
 * Reads the catalog's entry for a package from `pnpm-workspace.yaml`.
 *
 * - Only the default `catalog:` block counts, so an `overrides:` entry of the
 *   same name never does.
 *
 * @returns The entry's value as written, or nothing when it has none.
 */
export function readCatalogEntry({
  name,
  text,
}: {
  /** The package's name. */
  name: string;

  /** `pnpm-workspace.yaml`'s text, with LF line endings. */
  text: string;
}): string | undefined {
  const lines = text.split("\n");
  const start = lines.indexOf("catalog:");

  if (start === -1) {
    return undefined;
  }

  for (const line of lines.slice(start + 1)) {
    if (/^[^\s#]/u.test(line)) {
      return undefined;
    }

    if (line.startsWith(`  ${name}:`)) {
      return line.slice(`  ${name}:`.length).trim();
    }
  }

  return undefined;
}

/**
 * Sorts items by label, ignoring case and a leading emoji, keeping the order
 * of equal labels.
 *
 * @typeParam Item - The items' type.
 * @param items - The items.
 * @returns A sorted copy.
 */
export function sortByLabel<Item extends { label: string }>(
  items: readonly Item[]
): Item[] {
  return items
    .map((item) => ({ item, key: sortKey(item.label) }))
    .toSorted((left, right) => {
      if (left.key === right.key) {
        return 0;
      }

      return left.key < right.key ? -1 : 1;
    })
    .map(({ item }) => item);
}

/**
 * A GitHub page's URL on the branch.
 *
 * @returns The URL, its branch and path encoded.
 */
function branchUrl({
  context,
  file,
  view,
}: {
  /** What the badge reads. */
  context: BadgeContext;

  /** The file's or folder's path from the root, or none for the branch's. */
  file?: string | undefined;

  /** The page, as GitHub's path names it. */
  view: "blob" | "commits" | "tree";
}): string {
  const branch = `${githubUrl(context)}/${view}/${encodePath(context.branch)}`;

  return file === undefined ? branch : `${branch}/${encodePath(file)}`;
}

/**
 * The CI workflow's status image on the branch.
 *
 * @param context - What the badge reads.
 * @returns The image URL.
 */
function ciImage(context: BadgeContext): string {
  return workflowImage({
    context,
    file: context.workflow,
    label: "CI",
    logoSlug: "githubactions",
  });
}

/**
 * The `CI` badge of a package's README: the workflow's status on the branch.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none without the workflow.
 */
function ciPackageBadge(context: BadgeContext): Badge[] {
  if (!hasWorkflow({ context, file: context.workflow })) {
    return [];
  }

  return [
    {
      alt: `CI status on ${context.branch}`,
      image: ciImage(context),
      label: "CI",
      link: ciRunsLink(context),
    },
  ];
}

/**
 * The `CI` badge of a repo's README.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none without the workflow.
 */
function ciRepoBadge(context: BadgeContext): Badge[] {
  if (!hasWorkflow({ context, file: context.workflow })) {
    return [];
  }

  return [
    {
      alt: "CI",
      image: ciImage(context),
      label: "CI",
      link: `${githubUrl(context)}/actions/workflows/${context.workflow}`,
    },
  ];
}

/**
 * The CI workflow's runs on the branch.
 *
 * @param context - What the badge reads.
 * @returns The link.
 */
function ciRunsLink(context: BadgeContext): string {
  return workflowRunsLink({ context, file: context.workflow });
}

/**
 * The `CodeQL` badge, when `jj-kit.badges.codeql` asks for it: `codeql.yml`'s
 * status on the branch.
 *
 * - GitHub's default CodeQL setup has no workflow file to find, so the message
 *   points to a custom badge.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none when the setting is off.
 * @throws {@link BadgeError} Without the workflow.
 */
function codeqlBadge(context: BadgeContext): Badge[] {
  if (context.config.codeql !== true) {
    return [];
  }

  if (!hasWorkflow({ context, file: CODEQL_WORKFLOW })) {
    throw new BadgeError(
      `"jj-kit.badges.codeql" needs .github/workflows/${CODEQL_WORKFLOW}; ` +
        `GitHub's default CodeQL setup has no file, so show it with ` +
        `"jj-kit.badges.custom"`
    );
  }

  return [
    {
      alt: `CodeQL status on ${context.branch}`,
      image: workflowImage({
        context,
        file: CODEQL_WORKFLOW,
        label: "CodeQL",
        logoSlug: "github",
      }),
      label: "CodeQL",
      link: workflowRunsLink({ context, file: CODEQL_WORKFLOW }),
    },
  ];
}

/**
 * Counts the packages an install of the README's package brings in directly:
 * the names in `dependencies` and `optionalDependencies`, each once.
 *
 * @param manifest - The manifest.
 * @returns The count, 0 when it has neither field.
 * @throws {@link BadgeError} When a field isn't an object.
 */
function countDependencies(manifest: Manifest): number {
  const names = (["dependencies", "optionalDependencies"] as const).flatMap(
    (field) => {
      const value = manifest[field] ?? {};

      if (!isObject(value)) {
        throw new BadgeError(
          `"jj-kit.badges.dependencies" needs the README's package.json's ` +
            `"${field}" to be an object`
        );
      }

      return Object.keys(value);
    }
  );

  return new Set(names).size;
}

/**
 * The `coverage` badge: the gate `jj-kit.badges.coverage` states.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none when the setting is unset.
 * @throws {@link BadgeError} Without the CI workflow, which enforces the gate.
 */
function coverageBadge(context: BadgeContext): Badge[] {
  const { coverage } = context.config;

  if (coverage === undefined) {
    return [];
  }

  if (!hasWorkflow({ context, file: context.workflow })) {
    throw new BadgeError(
      `"jj-kit.badges.coverage" needs .github/workflows/${context.workflow}, ` +
        `the CI that enforces the gate`
    );
  }

  return [
    {
      alt: `Test coverage, enforced at ${String(coverage)}%`,
      image: staticImage({
        color: "brightgreen",
        label: "coverage",
        logoSlug: "vitest",
        message: `${String(coverage)}%`,
      }),
      label: "coverage",
      link: ciRunsLink(context),
    },
  ];
}

/**
 * The badges `jj-kit.badges.custom` describes, in its order.
 *
 * @param context - What the badges read.
 * @returns The badges, their URLs' parentheses encoded.
 */
function customBadges(context: BadgeContext): Badge[] {
  const { custom = [] } = context.config;

  return custom.map((badge) => ({
    ...badge,
    image: encodeParentheses(badge.image),
    link: encodeParentheses(badge.link),
  }));
}

/**
 * The `dependencies` badge, when `jj-kit.badges.dependencies` asks for it: a
 * static count of the runtime dependencies.
 *
 * @returns The badge, or none when the setting is off.
 * @throws {@link BadgeError} When a dependency field isn't an object.
 */
function dependenciesBadge({
  context,
  link,
}: {
  /** What the badge reads. */
  context: BadgeContext;

  /** Where it links: the `package.json` it counts from. */
  link: string;
}): Badge[] {
  if (context.config.dependencies !== true) {
    return [];
  }

  const count = countDependencies(context.manifest);

  return [
    {
      alt: "Runtime dependencies",
      image: staticImage({
        color: count === 0 ? "brightgreen" : "blue",
        label: "dependencies",
        logoSlug: "npm",
        message: String(count),
      }),
      label: "dependencies",
      link,
    },
  ];
}

/**
 * The `dependencies` badge of a package's README, with an absolute link.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none when the setting is off.
 */
function dependenciesPackageBadge(context: BadgeContext): Badge[] {
  return dependenciesBadge({
    context,
    link: branchUrl({ context, file: manifestFile(context), view: "blob" }),
  });
}

/**
 * The `dependencies` badge of a repo's README, linking to the `package.json`
 * beside it.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none when the setting is off.
 */
function dependenciesRepoBadge(context: BadgeContext): Badge[] {
  return dependenciesBadge({ context, link: MANIFEST_FILE });
}

/**
 * The `downloads` badge: npm downloads a month.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none for a private package.
 */
function downloadsBadge(context: BadgeContext): Badge[] {
  return npmRouteBadge({
    alt: "npm downloads per month",
    context,
    label: "downloads",
    route: "npm/dm",
  });
}

/**
 * Percent-encodes each segment of a repo-relative path or a branch name for a
 * URL, so a space or `)` can't end the Markdown link, nor a `#` or `?` the
 * path.
 *
 * @param file - The path or branch, with `/` between segments.
 * @returns The encoded path.
 */
function encodePath(file: string): string {
  return file
    .split("/")
    .map((segment) => encodeQuery(segment))
    .join("/");
}

/**
 * Tells whether an `exports` value has a `types` condition naming a
 * declaration file, at any depth.
 *
 * @param value - The `exports` value, or a part of it.
 * @returns Whether one does.
 */
function exportsHaveTypes(value: unknown): boolean {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  return Object.entries(value).some(([key, entry]) =>
    key === "types" ? isDeclarationFile(entry) : exportsHaveTypes(entry)
  );
}

/**
 * The `GitHub` badge: the repo's name, linking to the README's folder.
 *
 * @param context - What the badge reads.
 * @returns The badge.
 */
function githubBadge(context: BadgeContext): Badge[] {
  const { name, owner } = context.repository;

  const folder =
    context.directory === ""
      ? githubUrl(context)
      : branchUrl({ context, file: context.directory, view: "tree" });

  return [
    {
      alt: "Source on GitHub",
      image: staticImage({
        color: "181717",
        label: "GitHub",
        logoSlug: "github",
        message: `${owner}/${name}`,
      }),
      label: "GitHub",
      link: folder,
    },
  ];
}

/**
 * The repository's GitHub URL.
 *
 * @param context - What the badge reads.
 * @returns The URL.
 */
function githubUrl(context: BadgeContext): string {
  const { name, owner } = context.repository;

  return `https://github.com/${owner}/${name}`;
}

/**
 * Tells whether the manifest declares types the `types` badge's pattern
 * reads: a `types` key, top-level or an `exports` condition, naming a
 * declaration file; `typings` or a `.d.ts` under another key never matches.
 *
 * @param manifest - The manifest, as packed.
 * @returns Whether it does.
 */
function hasTypes(manifest: Manifest): boolean {
  return (
    isDeclarationFile(manifest.types) || exportsHaveTypes(manifest.exports)
  );
}

/**
 * Tells whether a workflow file exists under the root's
 * `.github/workflows/`.
 *
 * @returns Whether it exists.
 */
function hasWorkflow({
  context,
  file,
}: {
  /** What the badge reads. */
  context: BadgeContext;

  /** The workflow's file name. */
  file: string;
}): boolean {
  return existsSync(path.join(context.root.dir, ".github", "workflows", file));
}

/**
 * Tells whether a value names a `.d.ts`, `.d.mts` or `.d.cts` file.
 *
 * @param value - The value.
 * @returns Whether it does.
 */
function isDeclarationFile(value: unknown): boolean {
  return typeof value === "string" && DECLARATION_FILE.test(value);
}

/**
 * Tells whether the package is published, so badges that read npm apply.
 *
 * @param context - What the badge reads.
 * @returns Whether its manifest isn't `private`.
 */
function isPublished(context: BadgeContext): boolean {
  return context.manifest.private !== true;
}

/**
 * The `last commit` badge, when `jj-kit.badges.lastCommit` asks for it: the
 * time since the branch's last commit to the README's folder.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none when the setting is off.
 * @throws {@link BadgeError} For a branch or folder shields.io's route refuses.
 */
function lastCommitBadge(context: BadgeContext): Badge[] {
  if (context.config.lastCommit !== true) {
    return [];
  }

  if (!isLastCommitBranch(context.branch)) {
    throw new BadgeError(
      `"jj-kit.badges.lastCommit": shields.io's badge refuses the # in the ` +
        `branch ${context.branch}; rename the branch, or remove the setting`
    );
  }

  if (!isLastCommitPath(context.directory)) {
    throw new BadgeError(
      `"jj-kit.badges.lastCommit": shields.io's badge refuses the folder ` +
        `name ${context.directory}; rename the folder, or remove the setting`
    );
  }

  const { name, owner } = context.repository;
  const folder = context.directory === "" ? undefined : context.directory;

  return [
    {
      alt: `Last commit to ${context.branch}`,
      image: shieldsImage({
        params: [["path", folder], ...logo("github")],
        path: `github/last-commit/${owner}/${name}/${encodePath(context.branch)}`,
      }),
      label: "last commit",
      link: branchUrl({ context, file: folder, view: "commits" }),
    },
  ];
}

/**
 * The `last updated` badge: the time since the latest publish.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none for a private package.
 */
function lastUpdatedBadge(context: BadgeContext): Badge[] {
  return npmRouteBadge({
    alt: "Last published",
    context,
    label: "last updated",
    route: "npm/last-update",
  });
}

/**
 * Tells whether the license badges apply: a `license` and a `LICENSE` file at
 * the root to link to.
 *
 * @param context - What the badge reads.
 * @returns The license, or nothing.
 */
function licenseOf(context: BadgeContext): string | undefined {
  const { license } = context.manifest;

  return license !== undefined &&
    existsSync(path.join(context.root.dir, LICENSE_FILE))
    ? license
    : undefined;
}

/**
 * The `license` badge of a package's README: the published license.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none for a private package or no license.
 */
function licensePackageBadge(context: BadgeContext): Badge[] {
  if (!isPublished(context) || licenseOf(context) === undefined) {
    return [];
  }

  return [
    {
      alt: "License",
      image: shieldsImage({
        params: logo("opensourceinitiative"),
        path: `npm/l/${packageName(context)}`,
      }),
      label: "license",
      link: branchUrl({ context, file: LICENSE_FILE, view: "blob" }),
    },
  ];
}

/**
 * The `license` badge of a repo's README: GitHub's reading of `LICENSE`.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none without a license.
 */
function licenseRepoBadge(context: BadgeContext): Badge[] {
  const license = licenseOf(context);

  if (license === undefined) {
    return [];
  }

  const { name, owner } = context.repository;

  return [
    {
      alt: `License: ${license}`,
      image: shieldsImage({
        params: logo("opensourceinitiative"),
        path: `github/license/${owner}/${name}`,
      }),
      label: "license",
      link: encodePath(path.posix.relative(context.directory, LICENSE_FILE)),
    },
  ];
}

/**
 * The `lint` badge of a repo's README, naming ESLint.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none without an `eslint` dev dependency.
 */
function lintBadge(context: BadgeContext): Badge[] {
  return toolBadge({
    alt: "ESLint",
    color: "4B32C3",
    context,
    label: "lint",
    link: "https://eslint.org/",
    tool: "eslint",
  });
}

/**
 * The README's own `package.json`, from the root.
 *
 * @param context - What the badge reads.
 * @returns The path, with `/` between segments.
 */
function manifestFile(context: BadgeContext): string {
  return path.posix.join(context.directory, MANIFEST_FILE);
}

/**
 * Runs a regex badge's pattern over the local file shields.io will read, and
 * checks it captures what the file says.
 *
 * - A pattern that misses here would render a broken badge, so it fails the
 *   command instead.
 *
 * @param source - The file, its pattern and the value it must capture.
 * @throws {@link BadgeError} When the pattern misses or captures another
 *   value.
 */
function matchLocally(source: RegexSource): void {
  const captured = new RegExp(source.search, "u").exec(source.text)?.[1];

  if (captured !== source.expected) {
    throw new BadgeError(
      `${source.file}: shields.io's pattern ${source.search} reads ` +
        `${captured === undefined ? "nothing" : `"${captured}"`}, not ` +
        `"${source.expected}"; ${source.advice}`
    );
  }
}

/**
 * The `node` badge of a package's README: the `engines.node` range on npm.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none for a private package or no range.
 */
function nodePackageBadge(context: BadgeContext): Badge[] {
  if (context.manifest.engines?.node === undefined) {
    return [];
  }

  return npmRouteBadge({
    alt: "Node.js engine range",
    context,
    label: "node",
    link: NODE_SITE,
    logoSlug: "nodedotjs",
    route: "node/v",
  });
}

/**
 * The `node` badge of a repo's README: a static `engines.node` range.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none without a range.
 */
function nodeRepoBadge(context: BadgeContext): Badge[] {
  const range = context.manifest.engines?.node;

  if (range === undefined) {
    return [];
  }

  return [
    {
      alt: `Node ${range}`,
      image: staticImage({
        color: "5FA04E",
        label: "node",
        logoSlug: "nodedotjs",
        message: range,
      }),
      label: "node",
      link: NODE_SITE,
    },
  ];
}

/**
 * Writes a repo-relative folder path one way, so `./docs/decisions/` and
 * `docs/decisions` compare equal.
 *
 * @param folder - The folder's path.
 * @returns The path, normalized, with no trailing slash.
 */
function normalizeFolder(folder: string): string {
  return path.posix.normalize(folder).replace(TRAILING_SLASH, "");
}

/**
 * The `npm` badge: the latest version.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none for a private package.
 */
function npmBadge(context: BadgeContext): Badge[] {
  return npmRouteBadge({
    alt: "npm version",
    context,
    label: "npm",
    route: "npm/v",
  });
}

/**
 * The package's npm page.
 *
 * @param context - What the badge reads.
 * @returns The URL.
 */
function npmPage(context: BadgeContext): string {
  return `https://www.npmjs.com/package/${packageName(context)}`;
}

/**
 * A badge from a shields.io route that takes the package's name, for a
 * published package.
 *
 * @returns The badge, or none for a private package.
 */
function npmRouteBadge({
  alt,
  context,
  label,
  link,
  logoSlug = "npm",
  route,
}: {
  /** The alt text. */
  alt: string;

  /** What the badge reads. */
  context: BadgeContext;

  /** The label it sorts by. */
  label: string;

  /** Where it links, by default the npm page. */
  link?: string;

  /** The Simple Icons slug. */
  logoSlug?: string;

  /** The route before the package's name, such as `npm/v`. */
  route: string;
}): Badge[] {
  if (!isPublished(context)) {
    return [];
  }

  return [
    {
      alt,
      image: shieldsImage({
        params: logo(logoSlug),
        path: `${route}/${packageName(context)}`,
      }),
      label,
      link: link ?? npmPage(context),
    },
  ];
}

/**
 * The `okf` badge, labeled `📚 OKF` unless `jj-kit.badges.okfLabel` is set:
 * the bundle's OKF version, linking to the record behind the package's design.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none when `jj-kit.badges.okf` is unset.
 * @throws {@link BadgeError} When the path holds a backslash, the record, its
 *   bundle's `index.md` or its `okf_version` is missing, the folder isn't one
 *   of okf-tools' bundles, or `okf.config.json` can't be read.
 */
function okfBadge(context: BadgeContext): Badge[] {
  const { okf: file, okfLabel: label = OKF_LABEL } = context.config;

  if (file === undefined) {
    return [];
  }

  if (file.includes("\\")) {
    throw new BadgeError(
      `"jj-kit.badges.okf": ${file} holds a backslash, which GitHub doesn't ` +
        `read as a folder separator; write the path with /`
    );
  }

  const { dir } = context.root;

  if (
    path.posix.isAbsolute(file) ||
    file.split("/").includes("..") ||
    !existsSync(path.join(dir, file))
  ) {
    throw new BadgeError(
      `"jj-kit.badges.okf": ${file} isn't a record inside the repo`
    );
  }

  const record = composePath({ dir, file });
  const bundle = path.posix.dirname(record);
  const index = `${bundle}/index.md`;
  const { folders, setting } = readBundles(context.root);

  if (
    Array.isArray(folders) &&
    !folders.some(
      (entry) =>
        composePath({ dir, file: normalizeFolder(String(entry)) }) ===
        normalizeFolder(bundle)
    )
  ) {
    throw new BadgeError(
      `"jj-kit.badges.okf": ${bundle} isn't one of ${setting}`
    );
  }

  const text = toLf(readText({ file: index, path: path.join(dir, index) }));
  const version = new RegExp(OKF_SEARCH, "u").exec(text)?.[1];

  if (version === undefined) {
    throw new BadgeError(`${index}: has no okf_version for the badge to read`);
  }

  return [
    {
      alt: "Design decisions in OKF",
      image: regexImage({
        label,
        replace: "v$1",
        search: OKF_SEARCH,
        url: rawUrl({ context, file: index }),
      }),
      label,
      link: branchUrl({ context, file: record, view: "blob" }),
    },
  ];
}

/**
 * The package's npm name.
 *
 * @param context - What the badge reads.
 * @returns The name.
 * @throws {@link BadgeError} When the manifest has none.
 */
function packageName(context: BadgeContext): string {
  const { name } = context.manifest;

  if (name === undefined) {
    throw new BadgeError(
      'package.json: has no "name" for the npm badges to read'
    );
  }

  return name;
}

/**
 * The `peer <Tool>` badges: one per peer not marked `optional`.
 *
 * @param context - What the badge reads.
 * @returns The badges, or none for a private package.
 */
function peerBadges(context: BadgeContext): Badge[] {
  if (!isPublished(context)) {
    return [];
  }

  const { peerDependencies = {}, peerDependenciesMeta = {} } = context.manifest;

  return Object.keys(peerDependencies)
    .filter((peer) => peerDependenciesMeta[peer]?.optional !== true)
    .map((peer) => {
      const { label, link, logoSlug } = describePeer(peer);

      return {
        alt: `${label} peer range`,
        image: shieldsImage({
          params: [["label", `peer ${label}`], ...logo(logoSlug)],
          path: `npm/dependency-version/${packageName(context)}/peer/${peer}`,
        }),
        label: `peer ${label}`,
        link,
      };
    });
}

/**
 * The `pnpm` badge, from its image.
 *
 * @returns The badge.
 */
function pnpmBadge({
  context,
  image,
}: {
  /** What the badge reads. */
  context: BadgeContext;

  /** The image URL. */
  image: string;
}): Badge {
  return {
    alt: `pnpm version ${context.repository.name} uses`,
    image,
    label: "pnpm",
    link: PNPM_SITE,
  };
}

/**
 * The `pnpm` badge's image: the root `packageManager`'s version.
 *
 * @param context - What the badge reads.
 * @returns The image URL, or nothing when the repo doesn't pin pnpm.
 */
function pnpmImage(context: BadgeContext): string | undefined {
  const { manifest, manifestText } = context.root;
  const pinned = manifest.packageManager;

  if (pinned?.startsWith("pnpm@") !== true) {
    return undefined;
  }

  matchLocally({
    advice: PLAIN_VERSION,
    expected: pinned.slice("pnpm@".length),
    file: MANIFEST_FILE,
    search: PNPM_SEARCH,
    text: manifestText,
  });

  return regexImage({
    color: "F69220",
    label: "pnpm",
    logoSlug: "pnpm",
    replace: "$1",
    search: PNPM_SEARCH,
    url: rawUrl({ context, file: MANIFEST_FILE }),
  });
}

/**
 * The `pnpm` badge of a package's README, when `jj-kit.badges.pnpm` says its
 * commands run pnpm.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none when the setting is off.
 * @throws {@link BadgeError} When the root doesn't pin pnpm.
 */
function pnpmPackageBadge(context: BadgeContext): Badge[] {
  if (context.config.pnpm !== true) {
    return [];
  }

  const image = pnpmImage(context);

  if (image === undefined) {
    throw new BadgeError(
      '"jj-kit.badges.pnpm" needs the root package.json\'s ' +
        '"packageManager" to pin pnpm'
    );
  }

  return [pnpmBadge({ context, image })];
}

/**
 * The `pnpm` badge of a repo's README.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none when the root doesn't pin pnpm.
 */
function pnpmRepoBadge(context: BadgeContext): Badge[] {
  const image = pnpmImage(context);

  return image === undefined ? [] : [pnpmBadge({ context, image })];
}

/**
 * The `Prettier` badge, when `jj-kit.badges.prettier` asks for it: the
 * version the root pins.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none when the setting is off.
 * @throws {@link BadgeError} When the root has no `prettier` to read.
 */
function prettierBadge(context: BadgeContext): Badge[] {
  if (context.config.prettier !== true) {
    return [];
  }

  return requireVersion({
    badges: versionBadge({
      color: "F7B93E",
      context,
      label: "Prettier",
      link: "https://prettier.io/",
      tool: "prettier",
    }),
    tool: "prettier",
  });
}

/**
 * The `provenance` badge: whether the latest version is signed.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none for a private package.
 */
function provenanceBadge(context: BadgeContext): Badge[] {
  return registryRegexBadge({
    alt: "Provenance signed",
    color: "brightgreen",
    context,
    label: "provenance",
    logoSlug: "npm",
    replace: "signed",
    search: PROVENANCE_SEARCH,
  });
}

/**
 * A file's URL on `raw.githubusercontent.com`, on the branch.
 *
 * @returns The URL.
 */
function rawUrl({
  context,
  file,
}: {
  /** What the badge reads. */
  context: BadgeContext;

  /** The file's path from the root. */
  file: string;
}): string {
  const { name, owner } = context.repository;

  return `https://raw.githubusercontent.com/${owner}/${name}/${encodePath(context.branch)}/${encodePath(file)}`;
}

/**
 * A regex badge over the latest version's npm metadata, for a published
 * package.
 *
 * @returns The badge, or none for a private package.
 */
function registryRegexBadge({
  alt,
  color,
  context,
  label,
  logoSlug,
  replace,
  search,
}: {
  /** The alt text. */
  alt: string;

  /** The message's color, or shields.io's default. */
  color?: string;

  /** What the badge reads. */
  context: BadgeContext;

  /** The label, which it sorts by too. */
  label: string;

  /** The Simple Icons slug. */
  logoSlug: string;

  /** What a match shows. */
  replace: string;

  /** The pattern. */
  search: string;
}): Badge[] {
  if (!isPublished(context)) {
    return [];
  }

  return [
    {
      alt,
      image: regexImage({
        color,
        label,
        logoSlug,
        replace,
        search,
        url: `https://registry.npmjs.org/${packageName(context)}/latest`,
      }),
      label,
      link: npmPage(context),
    },
  ];
}

/**
 * The `release` badge, when `jj-kit.badges.release` asks for it: the repo's
 * latest GitHub release.
 *
 * - It reads "no releases or repo not found" until the first release, which no
 *   local file shows.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none when the setting is off.
 * @throws {@link BadgeError} For a README in a folder, where the latest
 *   release may be another package's.
 */
function releaseBadge(context: BadgeContext): Badge[] {
  if (context.config.release !== true) {
    return [];
  }

  if (context.directory !== "") {
    throw new BadgeError(
      `"jj-kit.badges.release" needs a README at the repo's root, since the ` +
        `latest release may be another package's`
    );
  }

  const { name, owner } = context.repository;

  return [
    {
      alt: "Latest GitHub release",
      image: shieldsImage({
        params: logo("github"),
        path: `github/v/release/${owner}/${name}`,
      }),
      label: "release",
      link: `${githubUrl(context)}/releases`,
    },
  ];
}

/**
 * Fails when a version badge a setting asks for has no version to read.
 *
 * @returns The badges, at least one.
 * @throws {@link BadgeError} When there are none.
 */
function requireVersion({
  badges,
  tool,
}: {
  /** What {@link versionBadge} built. */
  badges: Badge[];

  /** The tool's npm name, which is also its setting's. */
  tool: VersionedTool;
}): Badge[] {
  if (badges.length === 0) {
    throw new BadgeError(
      `"jj-kit.badges.${tool}" needs ${tool} in ${WORKSPACE_FILE}'s ` +
        `catalog or the root package.json's devDependencies`
    );
  }

  return badges;
}

/**
 * The `OpenSSF Scorecard` badge: the score `scorecard.yml` publishes.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none without the workflow.
 */
function scorecardBadge(context: BadgeContext): Badge[] {
  if (!hasWorkflow({ context, file: SCORECARD_WORKFLOW })) {
    return [];
  }

  const { name, owner } = context.repository;

  return [
    {
      alt: "OpenSSF Scorecard",
      image: shieldsImage({
        params: [["label", "OpenSSF Scorecard"]],
        path: `ossf-scorecard/github.com/${owner}/${name}`,
      }),
      label: "OpenSSF Scorecard",
      link: `https://scorecard.dev/viewer/?uri=github.com/${owner}/${name}`,
    },
  ];
}

/**
 * The `OpenSSF Scorecard` badge of a package's README, when
 * `jj-kit.badges.scorecard` asks for it: the repo row's own.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none when the setting is off.
 * @throws {@link BadgeError} Without the workflow, which publishes the score.
 */
function scorecardPackageBadge(context: BadgeContext): Badge[] {
  if (context.config.scorecard !== true) {
    return [];
  }

  const badges = scorecardBadge(context);

  if (badges.length === 0) {
    throw new BadgeError(
      `"jj-kit.badges.scorecard" needs .github/workflows/` +
        `${SCORECARD_WORKFLOW}, the workflow that publishes the score`
    );
  }

  return badges;
}

/**
 * A label's sort key: lowercase, with any leading emoji dropped.
 *
 * @param label - The label.
 * @returns The key.
 */
function sortKey(label: string): string {
  return label.replace(LEADING_EMOJI, "").toLowerCase();
}

/**
 * The `stars` badge, when `jj-kit.badges.stars` asks for it.
 *
 * - shields.io draws this badge in its `social` style unless told otherwise,
 *   unlike the rest of the row.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none when the setting is off.
 */
function starsBadge(context: BadgeContext): Badge[] {
  if (context.config.stars !== true) {
    return [];
  }

  const { name, owner } = context.repository;

  return [
    {
      alt: "GitHub stars",
      image: shieldsImage({
        params: [["style", "flat"], ...logo("github")],
        path: `github/stars/${owner}/${name}`,
      }),
      label: "stars",
      link: `${githubUrl(context)}/stargazers`,
    },
  ];
}

/**
 * The `tests` badge of a repo's README, naming Vitest.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none without a `vitest` dev dependency.
 */
function testsBadge(context: BadgeContext): Badge[] {
  return toolBadge({
    alt: "Vitest",
    color: "6E9F18",
    context,
    label: "tests",
    link: "https://vitest.dev/",
    tool: "vitest",
  });
}

/**
 * A static badge naming a tool, when the README's manifest has it as a dev
 * dependency.
 *
 * @returns The badge, or none without the dev dependency.
 */
function toolBadge({
  alt,
  color,
  context,
  label,
  link,
  tool,
}: {
  /** The alt text, the tool's name. */
  alt: string;

  /** The message's color. */
  color: string;

  /** What the badge reads. */
  context: BadgeContext;

  /** The label, such as `lint`. */
  label: string;

  /** The tool's site. */
  link: string;

  /** The tool's npm name, which is also its Simple Icons slug. */
  tool: string;
}): Badge[] {
  if (context.manifest.devDependencies?.[tool] === undefined) {
    return [];
  }

  return [
    {
      alt,
      image: staticImage({ color, label, logoSlug: tool, message: alt }),
      label,
      link,
    },
  ];
}

/**
 * The `types` badge: whether the latest version bundles its declarations.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none for a private package or no declarations.
 */
function typesBadge(context: BadgeContext): Badge[] {
  if (!hasTypes(context.manifest)) {
    return [];
  }

  return registryRegexBadge({
    alt: "Types bundled",
    context,
    label: "types",
    logoSlug: "typescript",
    replace: "bundled",
    search: TYPES_SEARCH,
  });
}

/**
 * The `TypeScript` badge both rows show: the catalog's `typescript` entry, or
 * else the root's `typescript` dev dependency.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none when the root has neither.
 */
function typescriptBadge(context: BadgeContext): Badge[] {
  return versionBadge({
    color: "3178C6",
    context,
    label: "TypeScript",
    link: "https://www.typescriptlang.org/",
    tool: "typescript",
  });
}

/**
 * The `TypeScript` badge of a package's README, when
 * `jj-kit.badges.typescript` asks for it: the repo row's own.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none when the setting is off.
 * @throws {@link BadgeError} When the root has no `typescript` to read.
 */
function typescriptPackageBadge(context: BadgeContext): Badge[] {
  if (context.config.typescript !== true) {
    return [];
  }

  return requireVersion({
    badges: typescriptBadge(context),
    tool: "typescript",
  });
}

/**
 * The `unpacked size` badge: the published tarball's unpacked size.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none for a private package.
 */
function unpackedSizeBadge(context: BadgeContext): Badge[] {
  return npmRouteBadge({
    alt: "Unpacked size",
    context,
    label: "unpacked size",
    route: "npm/unpacked-size",
  });
}

/**
 * A badge showing the version of a tool the root pins, read live.
 *
 * @returns The badge, or none when the root has no such tool.
 * @throws {@link BadgeError} When the pattern would misread the version.
 */
function versionBadge({
  color,
  context,
  label,
  link,
  tool,
}: {
  /** The message's color. */
  color: string;

  /** What the badge reads. */
  context: BadgeContext;

  /** The label, the tool's name. */
  label: string;

  /** The tool's site. */
  link: string;

  /** The tool's npm name, which is also its Simple Icons slug. */
  tool: VersionedTool;
}): Badge[] {
  const source = versionSource({ root: context.root, tool });

  if (source === undefined) {
    return [];
  }

  matchLocally(source);

  return [
    {
      alt: `${label} version ${context.repository.name} uses`,
      image: regexImage({
        color,
        label,
        logoSlug: tool,
        replace: "$1",
        search: source.search,
        url: rawUrl({ context, file: source.file }),
      }),
      label,
      link,
    },
  ];
}

/**
 * Picks the file a tool's version badge reads: the catalog when it has an
 * entry for the tool, else the root `package.json`'s dev dependency.
 *
 * @returns The source, or nothing when neither has one.
 * @throws {@link BadgeError} When the dev dependency points to a catalog entry
 *   that isn't there.
 */
function versionSource({
  root,
  tool,
}: {
  /** The root's facts. */
  root: RootFacts;

  /** The tool's npm name. */
  tool: VersionedTool;
}): RegexSource | undefined {
  const catalogEntry =
    root.workspaceText === undefined
      ? undefined
      : readCatalogEntry({ name: tool, text: root.workspaceText });

  if (root.workspaceText !== undefined && catalogEntry !== undefined) {
    return {
      advice:
        `make the catalog's entry the file's first ${tool} line indented ` +
        `two spaces, as a plain MAJOR.MINOR.PATCH`,
      expected: catalogEntry,
      file: WORKSPACE_FILE,
      search: String.raw`\n  ${tool}: ${VERSION_SEARCH}\n`,
      text: root.workspaceText,
    };
  }

  const devDependency = root.manifest.devDependencies?.[tool];

  if (devDependency?.startsWith("catalog:") === true) {
    throw new BadgeError(
      `package.json: ${tool} is "${devDependency}", but ` +
        `${WORKSPACE_FILE} has no ${tool} entry, indented two spaces, ` +
        `in a top-level "catalog:" line's block`
    );
  }

  return devDependency === undefined
    ? undefined
    : {
        advice: PLAIN_VERSION,
        expected: devDependency,
        file: MANIFEST_FILE,
        search: `"${tool}": "${VERSION_SEARCH}"`,
        text: root.manifestText,
      };
}

/**
 * The `VS Code` badge, when `jj-kit.badges.vscode` asks for it: the README's
 * own `engines.vscode` range, read live.
 *
 * - It has no logo, since shields.io draws none for VS Code.
 *
 * @param context - What the badge reads.
 * @returns The badge, or none when the setting is off.
 * @throws {@link BadgeError} Without a range.
 */
function vscodeBadge(context: BadgeContext): Badge[] {
  if (context.config.vscode !== true) {
    return [];
  }

  const range = context.manifest.engines?.vscode;

  if (typeof range !== "string" || range.trim() === "") {
    throw new BadgeError(
      `"jj-kit.badges.vscode" needs a range in the README's package.json's ` +
        `"engines.vscode"`
    );
  }

  return [
    {
      alt: "VS Code engine range",
      image: jsonImage({
        color: "0078D4",
        label: "VS Code",
        path: "$.engines.vscode",
        url: rawUrl({ context, file: manifestFile(context) }),
      }),
      label: "VS Code",
      link: "https://code.visualstudio.com/",
    },
  ];
}

/**
 * A workflow's status image on the branch.
 *
 * @returns The image URL.
 */
function workflowImage({
  context,
  file,
  label,
  logoSlug,
}: {
  /** What the badge reads. */
  context: BadgeContext;

  /** The workflow's file name. */
  file: string;

  /** The badge's label. */
  label: string;

  /** The Simple Icons slug. */
  logoSlug: string;
}): string {
  const { name, owner } = context.repository;

  return shieldsImage({
    params: [["branch", context.branch], ["label", label], ...logo(logoSlug)],
    path: `github/actions/workflow/status/${owner}/${name}/${file}`,
  });
}

/**
 * A workflow's runs on the branch.
 *
 * @returns The link.
 */
function workflowRunsLink({
  context,
  file,
}: {
  /** What the badge reads. */
  context: BadgeContext;

  /** The workflow's file name. */
  file: string;
}): string {
  return (
    `${githubUrl(context)}/actions/workflows/${file}` +
    `?query=${encodeQuery(`branch:${context.branch}`)}`
  );
}
