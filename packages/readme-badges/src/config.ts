import type { Manifest } from "./manifest.ts";
import type { Badge } from "./shields.ts";

import { checkBoolean, checkLabel, isObject } from "./checks.ts";
import { checkCustom } from "./custom.ts";
import { BadgeError } from "./errors.ts";

/** The `jj-kit.badges` settings in a README's own `package.json`. */
export type BadgesConfig = {
  /** Whether the row shows `codeql.yml`'s status. */
  codeql?: boolean;

  /** The coverage gate, in percent, a static `coverage` badge states. */
  coverage?: number;

  /** Badges the kit doesn't make, as the row should write them. */
  custom?: Badge[];

  /** Whether the row counts the package's runtime dependencies. */
  dependencies?: boolean;

  /** Whether the row shows the time since the folder's last commit. */
  lastCommit?: boolean;

  /** The repo-relative path of the OKF record the `okf` badge links to. */
  okf?: string;

  /** The `okf` badge's whole label, emoji included, `📚 OKF` unless given. */
  okfLabel?: string;

  /** Whether the package's commands run pnpm, for the `pnpm` badge. */
  pnpm?: boolean;

  /** Whether the row shows the root's Prettier version. */
  prettier?: boolean;

  /** Whether the row shows the repo's latest GitHub release. */
  release?: boolean;

  /** Whether the package row shows the repo's `OpenSSF Scorecard` badge. */
  scorecard?: boolean;

  /** The badge set, when the default from `private` is wrong. */
  set?: BadgeSet;

  /** Whether the row shows the repo's GitHub stars. */
  stars?: boolean;

  /** Whether the package row shows the root's `TypeScript` badge. */
  typescript?: boolean;

  /** Whether the row shows the `engines.vscode` range. */
  vscode?: boolean;
};

/** Which row a README gets: a published package's, or a repo's. */
export type BadgeSet = "package" | "repo";

/** The lowest coverage gate, in percent. */
const COVERAGE_MIN = 0;

/** The highest coverage gate, in percent: every line covered. */
const COVERAGE_MAX = 100;

/** Each setting's check, which returns a problem or nothing. */
const CHECKS: Record<
  keyof BadgesConfig,
  (value: unknown) => string | undefined
> = {
  codeql: checkBoolean,
  coverage: (value) =>
    typeof value === "number" && value >= COVERAGE_MIN && value <= COVERAGE_MAX
      ? undefined
      : `a number from ${String(COVERAGE_MIN)} to ${String(COVERAGE_MAX)}`,
  custom: (value) => (Array.isArray(value) ? undefined : "a list of badges"),
  dependencies: checkBoolean,
  lastCommit: checkBoolean,
  okf: (value) =>
    typeof value === "string" && value.endsWith(".md")
      ? undefined
      : 'a repo-relative path to a ".md" record',
  okfLabel: checkLabel,
  pnpm: checkBoolean,
  prettier: checkBoolean,
  release: checkBoolean,
  scorecard: checkBoolean,
  set: (value) =>
    value === "package" || value === "repo" ? undefined : '"package" or "repo"',
  stars: checkBoolean,
  typescript: checkBoolean,
  vscode: checkBoolean,
};

/**
 * Reads and checks the `jj-kit.badges` settings.
 *
 * @returns The settings, empty when the manifest has none.
 * @throws {@link BadgeError} On an unknown setting, a wrong value, a custom
 *   badge that would break the row, or an `okfLabel` with no `okf`.
 */
export function parseConfig({
  file,
  manifest,
}: {
  /** The manifest's path, for the message. */
  file: string;

  /** The README's own manifest. */
  manifest: Manifest;
}): BadgesConfig {
  const kit = manifest["jj-kit"];
  const badges: unknown = isObject(kit) ? kit.badges : undefined;

  if (badges === undefined) {
    return {};
  }

  if (!isObject(badges)) {
    throw new BadgeError(`${file}: "jj-kit.badges" must be an object`);
  }

  for (const [key, value] of Object.entries(badges)) {
    const check = Object.hasOwn(CHECKS, key)
      ? CHECKS[key as keyof BadgesConfig]
      : undefined;

    if (check === undefined) {
      throw new BadgeError(
        `${file}: "jj-kit.badges.${key}" isn't a setting; ` +
          `use ${Object.keys(CHECKS).join(", ")}`
      );
    }

    const problem = check(value);

    if (problem !== undefined) {
      throw new BadgeError(
        `${file}: "jj-kit.badges.${key}" must be ${problem}`
      );
    }
  }

  if (Array.isArray(badges.custom)) {
    checkCustom({ badges: badges.custom, file });
  }

  if (badges.okfLabel !== undefined && badges.okf === undefined) {
    throw new BadgeError(
      `${file}: "jj-kit.badges.okfLabel" needs "jj-kit.badges.okf", the ` +
        `record its badge links to`
    );
  }

  // Every key and value was checked above.
  return badges;
}
