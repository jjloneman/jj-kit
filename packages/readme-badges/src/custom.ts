import type { Badge } from "./shields.ts";

import { checkLabel, isObject } from "./checks.ts";
import { BadgeError } from "./errors.ts";

/**
 * Characters that can break a badge, or the one after it, from its alt text.
 *
 * - A bracket or a backslash can end the image or its link early, and a
 *   backtick or `<` can pair with one in a later badge.
 *
 * - GitHub reads an alt text that opens with `^` as a footnote, and drops the
 *   image.
 *
 * - Prettier reads `$$`, `{{` or `{%` as opening a span that a later badge can
 *   close, and then drops that badge.
 */
const ALT_BREAKER = /[[\]<^{\\`]|\$\$/u;

/**
 * A character both of a custom badge's URLs may hold, or an encoded byte.
 *
 * - `;` is left out, since Markdown reads `&copy;` in a URL as `©`.
 */
const URL_CHARACTER = String.raw`[\w\-.~:/?@!$&'()*+,=]|%[\dA-Fa-f]{2}`;

/** The characters {@link URL_CHARACTER} allows, for a message. */
const URL_CHARACTER_NAMES = "letters, digits and -._~:/?@!$&'()*+,=";

/** An image on shields.io, written as the first run's pattern reads one. */
const IMAGE = new RegExp(
  String.raw`^https://img\.shields\.io/(?:${URL_CHARACTER})+$`,
  "u"
);

/** An `https://` link, which may have a fragment. */
const LINK = new RegExp(`^https://(?:${URL_CHARACTER}|#)+$`, "u");

/** Each field's check, which returns a problem or nothing. */
const CHECKS: Record<keyof Badge, (value: unknown) => string | undefined> = {
  alt: (value) =>
    checkLabel(value) === undefined && !ALT_BREAKER.test(String(value))
      ? undefined
      : "text with a letter or digit, no line breaks or control characters, " +
        "no space at either end, and none of [ ] < ^ { \\ ` $$",
  image: (value) =>
    typeof value === "string" && IMAGE.test(value)
      ? undefined
      : `a URL that starts with https://img.shields.io/ and holds only ` +
        `${URL_CHARACTER_NAMES}, with anything else percent-encoded`,
  label: checkLabel,
  link: (value) =>
    typeof value === "string" && LINK.test(value) && URL.canParse(value)
      ? undefined
      : `a URL that starts with https:// and holds only ` +
        `${URL_CHARACTER_NAMES}#, with anything else percent-encoded`,
};

/**
 * Checks each badge of a `jj-kit.badges.custom` list.
 *
 * @throws {@link BadgeError} On an entry that isn't an object, lacks a field,
 *   has one a badge doesn't, or has a value that would break the row.
 */
export function checkCustom({
  badges,
  file,
}: {
  /** The list's entries. */
  badges: readonly unknown[];

  /** The manifest's path, for the message. */
  file: string;
}): void {
  const fields = Object.keys(CHECKS).join(", ");

  for (const [index, badge] of badges.entries()) {
    const name = `jj-kit.badges.custom[${String(index)}]`;

    if (!isObject(badge)) {
      throw new BadgeError(
        `${file}: "${name}" must be an object with ${fields}`
      );
    }

    for (const key of Object.keys(badge)) {
      if (!Object.hasOwn(CHECKS, key)) {
        throw new BadgeError(
          `${file}: "${name}.${key}" isn't a field; use ${fields}`
        );
      }
    }

    for (const [key, check] of Object.entries(CHECKS)) {
      const problem = check(badge[key]);

      if (problem !== undefined) {
        throw new BadgeError(`${file}: "${name}.${key}" must be ${problem}`);
      }
    }
  }
}
