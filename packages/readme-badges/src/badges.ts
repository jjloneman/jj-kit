import { existsSync } from "node:fs";
import path from "node:path";

import type { BadgesConfig, BadgeSet } from "./config.ts";

import { BadgeError } from "./errors.ts";
import { type Manifest, readText, type Repository } from "./manifest.ts";
import { describePeer } from "./peers.ts";
import { type RootFacts, toLf } from "./repo.ts";
import {
  type Badge,
  encodeQuery,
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

/** The `pnpm` badges' pattern: `packageManager`'s `MAJOR.MINOR.PATCH`. */
const PNPM_SEARCH = String.raw`"packageManager": "pnpm@([0-9]+\.[0-9]+\.[0-9]+)`;

/** The `okf` badge's label, unless `jj-kit.badges.okfLabel` gives one. */
const OKF_LABEL = "📚 OKF";

/** The `okf` badge's pattern: the bundle's `okf_version`. */
const OKF_SEARCH = 'okf_version: "(.*)"';

/** The `provenance` badge's pattern: a SLSA provenance attestation. */
const PROVENANCE_SEARCH = String.raw`"predicateType":"https://slsa\.dev/provenance/v[0-9]+"`;

/** The `TypeScript` badge's pattern for the catalog entry, by its indent. */
const CATALOG_TYPESCRIPT_SEARCH = String.raw`\n  typescript: ([0-9]+\.[0-9]+\.[0-9]+)\n`;

/** The `TypeScript` badge's pattern for a root dev dependency. */
const DEV_TYPESCRIPT_SEARCH = String.raw`"typescript": "([0-9]+\.[0-9]+\.[0-9]+)"`;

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

/** The license file both `license` badges link to. */
const LICENSE_FILE = "LICENSE";

/** pnpm's workspace file, which holds the catalog. */
const WORKSPACE_FILE = "pnpm-workspace.yaml";

/** The OpenSSF Scorecard workflow the `OpenSSF Scorecard` badge needs. */
const SCORECARD_WORKFLOW = "scorecard.yml";

/** Node.js's site, which both `node` badges link to. */
const NODE_SITE = "https://nodejs.org/";

/** pnpm's site, which both `pnpm` badges link to. */
const PNPM_SITE = "https://pnpm.io/";

/** The badges of a published package's README, sorted by label. */
const PACKAGE_SET: readonly Definition[] = [
  ciPackageBadge,
  coverageBadge,
  downloadsBadge,
  githubBadge,
  lastUpdatedBadge,
  licensePackageBadge,
  nodePackageBadge,
  npmBadge,
  okfBadge,
  peerBadges,
  pnpmPackageBadge,
  provenanceBadge,
  scorecardPackageBadge,
  typesBadge,
  typescriptPackageBadge,
  unpackedSizeBadge,
];

/** The badges of a repo's README, in this fixed order. */
const REPO_SET: readonly Definition[] = [
  ciRepoBadge,
  licenseRepoBadge,
  scorecardBadge,
  nodeRepoBadge,
  pnpmRepoBadge,
  typescriptBadge,
  lintBadge,
  testsBadge,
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
 * The CI workflow's status image on the branch.
 *
 * @param context - What the badge reads.
 * @returns The image URL.
 */
function ciImage(context: BadgeContext): string {
  const { name, owner } = context.repository;

  return shieldsImage({
    params: [
      ["branch", context.branch],
      ["label", "CI"],
      ...logo("githubactions"),
    ],
    path: `github/actions/workflow/status/${owner}/${name}/${context.workflow}`,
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
  return (
    `${githubUrl(context)}/actions/workflows/${context.workflow}` +
    `?query=${encodeQuery(`branch:${context.branch}`)}`
  );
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
 * Percent-encodes each segment of a repo-relative path for a link, so a
 * space or `)` can't end the Markdown link.
 *
 * @param file - The path, with `/` between segments.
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
      : `${githubUrl(context)}/tree/${context.branch}/${encodePath(context.directory)}`;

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
      link: `${githubUrl(context)}/blob/${context.branch}/${LICENSE_FILE}`,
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
 * @throws {@link BadgeError} When the record, its bundle's `index.md` or its
 *   `okf_version` is missing, or the folder isn't in `okf.bundles`.
 */
function okfBadge(context: BadgeContext): Badge[] {
  const { okf: record, okfLabel: label = OKF_LABEL } = context.config;

  if (record === undefined) {
    return [];
  }

  const recordPath = path.join(context.root.dir, record);
  const bundle = path.posix.dirname(record);
  const index = `${bundle}/index.md`;
  const { bundles } = context.root.manifest.okf ?? {};

  if (
    path.posix.isAbsolute(record) ||
    record.split("/").includes("..") ||
    !existsSync(recordPath)
  ) {
    throw new BadgeError(
      `"jj-kit.badges.okf": ${record} isn't a record inside the repo`
    );
  }

  if (
    Array.isArray(bundles) &&
    !bundles.some(
      (entry) => normalizeFolder(String(entry)) === normalizeFolder(bundle)
    )
  ) {
    throw new BadgeError(
      `"jj-kit.badges.okf": ${bundle} isn't one of okf.bundles`
    );
  }

  const text = toLf(
    readText({ file: index, path: path.join(context.root.dir, index) })
  );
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
      link: `${githubUrl(context)}/blob/${context.branch}/${encodePath(record)}`,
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
    file: "package.json",
    search: PNPM_SEARCH,
    text: manifestText,
  });

  return regexImage({
    color: "F69220",
    label: "pnpm",
    logoSlug: "pnpm",
    replace: "$1",
    search: PNPM_SEARCH,
    url: rawUrl({ context, file: "package.json" }),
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

  return `https://raw.githubusercontent.com/${owner}/${name}/${context.branch}/${file}`;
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
  const source = typescriptSource(context.root);

  if (source === undefined) {
    return [];
  }

  matchLocally(source);

  return [
    {
      alt: `TypeScript version ${context.repository.name} uses`,
      image: regexImage({
        color: "3178C6",
        label: "TypeScript",
        logoSlug: "typescript",
        replace: "$1",
        search: source.search,
        url: rawUrl({ context, file: source.file }),
      }),
      label: "TypeScript",
      link: "https://www.typescriptlang.org/",
    },
  ];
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

  const badges = typescriptBadge(context);

  if (badges.length === 0) {
    throw new BadgeError(
      `"jj-kit.badges.typescript" needs typescript in ${WORKSPACE_FILE}'s ` +
        `catalog or the root package.json's devDependencies`
    );
  }

  return badges;
}

/**
 * Picks the file the `TypeScript` badge reads: the catalog when it has a
 * `typescript` entry, else the root `package.json`'s dev dependency.
 *
 * @param root - The root's facts.
 * @returns The source, or nothing when neither has one.
 */
function typescriptSource(root: RootFacts): RegexSource | undefined {
  const catalogEntry =
    root.workspaceText === undefined
      ? undefined
      : readCatalogEntry({ name: "typescript", text: root.workspaceText });

  if (root.workspaceText !== undefined && catalogEntry !== undefined) {
    return {
      advice:
        "make the catalog's entry the file's first typescript line indented " +
        "two spaces, as a plain MAJOR.MINOR.PATCH",
      expected: catalogEntry,
      file: WORKSPACE_FILE,
      search: CATALOG_TYPESCRIPT_SEARCH,
      text: root.workspaceText,
    };
  }

  const devDependency = root.manifest.devDependencies?.typescript;

  if (devDependency?.startsWith("catalog:") === true) {
    throw new BadgeError(
      `package.json: typescript is "${devDependency}", but ` +
        `${WORKSPACE_FILE} has no typescript entry, indented two spaces, ` +
        `in a top-level "catalog:" line's block`
    );
  }

  return devDependency === undefined
    ? undefined
    : {
        advice: PLAIN_VERSION,
        expected: devDependency,
        file: "package.json",
        search: DEV_TYPESCRIPT_SEARCH,
        text: root.manifestText,
      };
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
