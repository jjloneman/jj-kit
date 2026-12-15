import type { Manifest } from "./manifest.ts";

import { BadgeError } from "./errors.ts";

/** The `jj-kit.badges` settings in a README's own `package.json`. */
export type BadgesConfig = {
  /** The coverage gate, in percent, a static `coverage` badge states. */
  coverage?: number;

  /** The repo-relative path of the OKF record the `okf` badge links to. */
  okf?: string;

  /** The `okf` badge's whole label, emoji included, `📚 OKF` unless given. */
  okfLabel?: string;

  /** Whether the package's commands run pnpm, for the `pnpm` badge. */
  pnpm?: boolean;

  /** Whether the package row shows the repo's `OpenSSF Scorecard` badge. */
  scorecard?: boolean;

  /** The badge set, when the default from `private` is wrong. */
  set?: BadgeSet;

  /** Whether the package row shows the root's `TypeScript` badge. */
  typescript?: boolean;
};

/** Which row a README gets: a published package's, or a repo's. */
export type BadgeSet = "package" | "repo";

/** The lowest coverage gate, in percent. */
const COVERAGE_MIN = 0;

/** The highest coverage gate, in percent: every line covered. */
const COVERAGE_MAX = 100;

/**
 * A letter or digit, but not the digit a keycap emoji such as `1️⃣` opens with.
 */
const LETTER_OR_DIGIT = String.raw`[\p{L}\p{N}](?!\u{FE0F}?\u{20E3})`;

/** Any character but a line break, a control character or a lone surrogate. */
const LABEL_CHARACTER = String.raw`[^\p{Cc}\p{Cs}\p{Zl}\p{Zp}]`;

/** A badge label: a letter or digit somewhere, and no space at either end. */
const LABEL = new RegExp(
  `^(?=${LABEL_CHARACTER}*${LETTER_OR_DIGIT})` +
    String.raw`(?!\s)${LABEL_CHARACTER}+(?<!\s)$`,
  "u"
);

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
  okfLabel: (value) =>
    typeof value === "string" && LABEL.test(value)
      ? undefined
      : "text with a letter or digit, no line breaks or control characters, " +
        "and no space at either end",
  pnpm: checkBoolean,
  scorecard: checkBoolean,
  set: (value) =>
    value === "package" || value === "repo" ? undefined : '"package" or "repo"',
  typescript: checkBoolean,
};

/**
 * Reads and checks the `jj-kit.badges` settings.
 *
 * @returns The settings, empty when the manifest has none.
 * @throws {@link BadgeError} On an unknown setting, a wrong value, or an
 *   `okfLabel` with no `okf`.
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

  if (badges.okfLabel !== undefined && badges.okf === undefined) {
    throw new BadgeError(
      `${file}: "jj-kit.badges.okfLabel" needs "jj-kit.badges.okf", the ` +
        `record its badge links to`
    );
  }

  // Every key and value was checked above.
  return badges;
}

/**
 * Checks an on-or-off setting.
 *
 * @param value - The setting's value.
 * @returns The problem, or nothing for a boolean.
 */
function checkBoolean(value: unknown): string | undefined {
  return typeof value === "boolean" ? undefined : "a boolean";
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
