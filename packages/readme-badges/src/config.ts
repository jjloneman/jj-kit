import type { Manifest } from "./manifest.ts";

import { BadgeError } from "./errors.ts";

/** The `jj-kit.badges` settings in a README's own `package.json`. */
export type BadgesConfig = {
  /** The coverage gate, in percent, a static `coverage` badge states. */
  coverage?: number;

  /** The repo-relative path of the OKF record the `📚 OKF` badge links to. */
  okf?: string;

  /** Whether the package's commands run pnpm, for the `pnpm` badge. */
  pnpm?: boolean;

  /** The badge set, when the default from `private` is wrong. */
  set?: BadgeSet;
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
  coverage: (value) =>
    typeof value === "number" && value >= COVERAGE_MIN && value <= COVERAGE_MAX
      ? undefined
      : `a number from ${String(COVERAGE_MIN)} to ${String(COVERAGE_MAX)}`,
  okf: (value) =>
    typeof value === "string" && value.endsWith(".md")
      ? undefined
      : 'a repo-relative path to a ".md" record',
  pnpm: (value) => (typeof value === "boolean" ? undefined : "a boolean"),
  set: (value) =>
    value === "package" || value === "repo" ? undefined : '"package" or "repo"',
};

/**
 * Reads and checks the `jj-kit.badges` settings.
 *
 * @returns The settings, empty when the manifest has none.
 * @throws {@link BadgeError} On an unknown setting or a wrong value.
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

  // Every key and value was checked above.
  return badges;
}

/**
 * Tells whether a value is a plain JSON object.
 *
 * @param value - The value.
 * @returns Whether it's a non-null, non-array object.
 */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
