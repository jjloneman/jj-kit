/** One badge, as the row writes it: `[![alt](image)](link)`. */
export type Badge = {
  /** The image's alt text, naming the badge. */
  alt: string;

  /** The shields.io image URL. */
  image: string;

  /** The label the package row sorts by, such as `peer ESLint`. */
  label: string;

  /** Where the badge links. */
  link: string;
};

/** A query parameter: its name and value, left out when the value is. */
type Param = [name: string, value: string | undefined];

/** The radix of a percent-encoded byte, two hexadecimal digits (RFC 3986). */
const HEX_RADIX = 16;

/** shields.io's origin, which every image URL starts with. */
const SHIELDS = "https://img.shields.io";

/** Characters `encodeURIComponent` leaves raw that a badge URL must not. */
const LEFT_RAW = /[!'()*]/gu;

/** The color of every logo, which reads on each badge's colored label. */
const LOGO_COLOR = "white";

/** Characters a relative URL may hold, a `#` aside (RFC 3986). */
const URI_CHARACTERS = String.raw`[\w\-.~!$&'()*+,;=:@/?%]*`;

/**
 * A `path=` value shields.io's `last-commit` route takes: a relative URL, so
 * at most one `#`, and no `:` before the first `/`, `?` or `#`, where it would
 * read as a scheme.
 */
const LAST_COMMIT_PATH = new RegExp(
  `^(?![^/?#]*:)${URI_CHARACTERS}(?:#${URI_CHARACTERS})?$`,
  "u"
);

/**
 * Percent-encodes a whole URL's parentheses, leaving the rest as written.
 *
 * - A lone `)` would end the Markdown link early, and Prettier rewrites a URL
 *   that holds a pair.
 *
 * @param url - The URL.
 * @returns The URL with `%28` and `%29` in their place.
 */
export function encodeParentheses(url: string): string {
  return url.replaceAll("(", "%28").replaceAll(")", "%29");
}

/**
 * Percent-encodes a query value, `!'()*` included.
 *
 * - A raw `)` would end the Markdown link early, as the record warns, and the
 *   rows encode `(`, `)` and `*` the same way.
 *
 * @param value - The text to encode.
 * @returns The encoded text.
 */
export function encodeQuery(value: string): string {
  return encodeURIComponent(value).replaceAll(
    LEFT_RAW,
    (character) =>
      `%${character.charCodeAt(0).toString(HEX_RADIX).toUpperCase()}`
  );
}

/**
 * Escapes a static badge's text as shields.io's path reads it.
 *
 * - `-` and `_` separate the label, message and color, so each is doubled
 *   to stand for itself.
 *
 * @param text - The label or message.
 * @returns The escaped, percent-encoded text.
 */
export function escapeStatic(text: string): string {
  return encodeQuery(text.replaceAll("-", "--").replaceAll("_", "__"));
}

/**
 * Tells whether shields.io's `last-commit` route takes a branch.
 *
 * - shields.io decodes the path before it looks for a route, and no route's
 *   segment holds a `#`, so encoding it doesn't help; encoding it twice only
 *   asks GitHub for another branch.
 *
 * @param branch - The branch's name, not encoded.
 * @returns Whether it does.
 */
export function isLastCommitBranch(branch: string): boolean {
  return !branch.includes("#");
}

/**
 * Tells whether shields.io's `last-commit` route takes a folder as its `path=`.
 *
 * - The route checks the decoded value, so encoding the folder a second time
 *   only makes it ask GitHub for a folder that isn't there.
 *
 * @param folder - The folder's path from the root, not encoded.
 * @returns Whether it does.
 */
export function isLastCommitPath(folder: string): boolean {
  return LAST_COMMIT_PATH.test(folder);
}

/**
 * Builds a shields.io dynamic JSON badge's URL.
 *
 * @returns The image URL.
 */
export function jsonImage({
  color,
  label,
  path,
  url,
}: {
  /** The message's color. */
  color: string;

  /** The badge's label. */
  label: string;

  /** The JSONPath of the value to show, such as `$.version`. */
  path: string;

  /** The URL shields.io fetches. */
  url: string;
}): string {
  return shieldsImage({
    params: [
      ["url", url],
      ["query", path],
      ["label", label],
      ["color", color],
    ],
    path: "badge/dynamic/json",
  });
}

/**
 * The `logo` and `logoColor` parameters for a Simple Icons slug.
 *
 * @param slug - The Simple Icons slug, or none for a badge with no logo.
 * @returns The two parameters, or none.
 */
export function logo(slug: string | undefined): Param[] {
  return slug === undefined
    ? []
    : [
        ["logo", slug],
        ["logoColor", LOGO_COLOR],
      ];
}

/**
 * Builds a query string from parameters, in their order.
 *
 * @param params - Each parameter, left out when its value is undefined.
 * @returns The query, starting with `?`, or an empty string.
 */
export function query(params: Param[]): string {
  const pairs = params.flatMap(([name, value]) =>
    value === undefined ? [] : [`${name}=${encodeQuery(value)}`]
  );

  return pairs.length === 0 ? "" : `?${pairs.join("&")}`;
}

/**
 * Builds a shields.io dynamic regex badge's URL.
 *
 * @returns The image URL.
 */
export function regexImage({
  color,
  label,
  logoSlug,
  replace,
  search,
  url,
}: {
  /** The message's color, or shields.io's default. */
  color?: string | undefined;

  /** The badge's label. */
  label: string;

  /** The Simple Icons slug, or none. */
  logoSlug?: string;

  /** What the match is replaced with, such as `$1`. */
  replace: string;

  /** The regular expression shields.io runs over the fetched text. */
  search: string;

  /** The URL shields.io fetches. */
  url: string;
}): string {
  return `${SHIELDS}/badge/dynamic/regex${query([
    ["url", url],
    ["search", search],
    ["replace", replace],
    ["label", label],
    ["color", color],
    ...logo(logoSlug),
  ])}`;
}

/**
 * Writes one badge as Markdown.
 *
 * @param badge - The badge.
 * @returns Its `[![alt](image)](link)` line.
 */
export function renderBadge(badge: Badge): string {
  return `[![${badge.alt}](${badge.image})](${badge.link})`;
}

/**
 * Builds a shields.io URL from a path and its parameters.
 *
 * @returns The image URL.
 */
export function shieldsImage({
  params,
  path,
}: {
  /** The query parameters, in order. */
  params: Param[];

  /** The route, such as `npm/v/<name>`, with no leading slash. */
  path: string;
}): string {
  return `${SHIELDS}/${path}${query(params)}`;
}

/**
 * Builds a shields.io static badge's URL.
 *
 * @returns The image URL.
 */
export function staticImage({
  color,
  label,
  logoSlug,
  message,
}: {
  /** The message's color. */
  color: string;

  /** The badge's label. */
  label: string;

  /** The Simple Icons slug, or none. */
  logoSlug?: string;

  /** The badge's message. */
  message: string;
}): string {
  return shieldsImage({
    params: logo(logoSlug),
    path: `badge/${escapeStatic(label)}-${escapeStatic(message)}-${color}`,
  });
}
