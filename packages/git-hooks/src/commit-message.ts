/*
 * Checks a commit message, or a pull request's title, against the owner's
 * `<type>(<scope>): <gitmoji> <subject>` convention.
 *
 * - The `pr-title` action runs this file from the kit's source, with no
 *   install, so it and what it imports use only Node's built-ins.
 *
 * - It never prints or exits: each function returns what to change, so the
 *   hook and the action word one problem the same way.
 */

/** What a repo's commit messages may hold. */
export type CommitSettings = {
  /** The repo's own scopes, or `undefined` to take any lowercase one. */
  scopes: readonly string[] | undefined;

  /** The emojis each type takes, the usual one first. */
  types: ReadonlyMap<string, readonly string[]>;
};

/** The types and emojis of a repo that sets none, `AGENTS.md`'s table. */
export const DEFAULT_TYPES: ReadonlyMap<string, readonly string[]> = new Map([
  ["build", ["🛠️"]],
  ["chore", ["🔧", "🧹", "⬆️"]],
  ["ci", ["☁️"]],
  ["docs", ["📝"]],
  ["feat", ["✨"]],
  ["fix", ["🔧"]],
  ["perf", ["⚡️"]],
  ["refactor", ["🏗️"]],
  ["revert", ["⏪️"]],
  ["style", ["🎨"]],
  ["test", ["🧪"]],
]);

/**
 * The scopes every repo takes, whatever its list, since a tool writes them:
 * Renovate's `actions`, `deps` and `deps-dev`, okf-tools' `okf` and the
 * version PR's `release`.
 */
export const TOOL_SCOPES: readonly string[] = [
  "actions",
  "deps",
  "deps-dev",
  "okf",
  "release",
];

/** The emoji of the version PR, `chore(release): 🚀 version packages`. */
const RELEASE_EMOJI = "🚀";

/** The convention, as a message shows it. */
const SHAPE = "<type>(<scope>): <emoji> <subject>";

/** A scope: lowercase words, with no space, comma or parenthesis. */
const SCOPE = /^[\da-z][\d./_a-z-]*$/u;

/**
 * One pictograph, with an optional skin tone and variation selector.
 *
 * - The changelog formatter's own pattern, in
 *   `packages/changesets-changelog/src/index.ts`, so an emoji that passes
 *   here reaches the changelog; `commit-message.agreement.test.ts` holds the
 *   two together.
 *
 * - Escapes rather than the literal characters, since the variation selector
 *   is invisible in an editor.
 */
const PICTOGRAPH_SOURCE =
  String.raw`\p{Extended_Pictographic}` +
  String.raw`\p{Emoji_Modifier}?\u{FE0F}?`;

/** One gitmoji: a pictograph, optionally joined to more of the same. */
const GITMOJI_SOURCE =
  PICTOGRAPH_SOURCE + String.raw`(?:\u{200D}${PICTOGRAPH_SOURCE})*`;

/** A string that is one gitmoji and nothing else. */
const GITMOJI = new RegExp(`^${GITMOJI_SOURCE}$`, "u");

/** An emoji Unicode calls fully qualified, so it shows in color. */
const QUALIFIED_EMOJI = /^\p{RGI_Emoji}$/v;

/** The invisible character that asks for an emoji's color form. */
const VARIATION_SELECTOR = "\u{FE0F}";

/** What comes before the emoji: the type, the scope, a `!` and a colon. */
const PREFIX =
  /^(?<type>[^\s!():]+)(?:\((?<scope>[^()]*)\))?!?:(?<gap>\s*)(?<text>.*)$/u;

/** What follows the prefix: an emoji or its shortcode, then the subject. */
const EMOJI_AND_TEXT = new RegExp(
  `^(?<emoji>${GITMOJI_SOURCE}|:[a-z\\d_+-]+:)(?<gap>\\s*)(?<text>.*)$`,
  "u"
);

/** What a squash merge and a Renovate security PR add to a subject. */
const SUFFIXES = /(?: \[SECURITY\])?(?: \(#\d+\))*$/u;

/**
 * The commit okf-tools makes when records are signed off or a sign-off is
 * revoked, scoped by a folder the repo may not list.
 */
const OKF_SIGN_OFF =
  /^docs\([^()]+\): 📝 (?:verify|revoke sign-off on) \d+ \S.* records?$/u;

/** A subject git writes itself, or a commit a later rebase folds away. */
const GIT_SUBJECT = new RegExp(
  [
    String.raw`^(?:amend|fixup|squash)! `,
    String.raw`^(?:Reapply|Revert) "`,
    String.raw`^Merge (?:branch(?:es)?|commits?|tags?) '`,
    String.raw`^Merge pull request #\d`,
    String.raw`^Merge remote-tracking branch(?:es)? '`,
  ].join("|"),
  "u"
);

/** A trailer, such as `Closes: #12`, or the line `cherry-pick -x` adds. */
const TRAILER = new RegExp(
  String.raw`^(?:BREAKING CHANGE|[A-Za-z][A-Za-z\d-]*): \S` +
    String.raw`|^\(cherry picked from commit [\da-f]+\)$`,
  "u"
);

/**
 * Checks a message's body: a blank line after the subject, `-` bullets with
 * their other lines indented, then any trailers.
 *
 * @param message - the whole message, with git's comments removed.
 * @returns what to change, one entry per problem; empty when it passes.
 */
export function checkBody(message: string): string[] {
  const [, second = "", ...rest] = message.trimEnd().split("\n");
  const problems: string[] = [];

  if (second.trim() !== "") {
    problems.push("leave a blank line between the subject and the body");
  }

  const paragraphs = [second, ...rest]
    .join("\n")
    .split(/\n\s*\n/u)
    .map((paragraph) =>
      paragraph.split("\n").filter((line) => line.trim() !== "")
    );

  while (
    paragraphs.at(-1)?.every((line, index) => isTrailerLine({ index, line }))
  ) {
    paragraphs.pop();
  }

  const lines = paragraphs.flat();
  const firstBullet = lines.findIndex((line) => /^- \S/u.test(line));

  const stray = lines.find(
    (line, index) =>
      !/^- \S/u.test(line) &&
      (firstBullet === -1 || index < firstBullet || !/^\s/u.test(line))
  );

  if (stray !== undefined) {
    problems.push(
      'start each point of the body with "- ", and indent the lines under ' +
        `it, unlike "${stray.trim()}"`
    );
  }

  return problems;
}

/**
 * Checks one subject line, or a pull request's title.
 *
 * @returns what to change, one entry per problem; empty when it passes.
 */
export function checkSubject({
  settings,
  subject,
}: {
  /** What the repo's messages may hold. */
  settings: CommitSettings;

  /** The line to check. @example "feat(api): ✨ add a route (#12)" */
  subject: string;
}): string[] {
  // Only the end, since git keeps the spaces a subject starts with.
  const line = subject.trimEnd().replace(SUFFIXES, "");

  if (OKF_SIGN_OFF.test(line)) {
    return [];
  }

  const { gap, scope, text = "", type } = PREFIX.exec(line)?.groups ?? {};

  if (type === undefined) {
    return [`write it as ${SHAPE}, such as "feat(api): ✨ add a route"`];
  }

  const emojis = emojisFor({ scope, settings, type });
  const found = EMOJI_AND_TEXT.exec(text)?.groups;
  const words = found?.text ?? text;

  // A gap is wrong only when something follows it; `checkWords` asks for that.
  const isSpaced =
    text === "" ||
    (gap === " " && (found === undefined || words === "" || found.gap === " "));

  return [
    ...(emojis.length === 0
      ? [`"${type}" isn't a type; use ${listOf([...settings.types.keys()])}`]
      : checkEmoji({ emoji: found?.emoji, emojis, type })),
    ...checkScope({ scope, settings, type }),
    ...(isSpaced
      ? []
      : [`put one space after the colon and one after the emoji: ${SHAPE}`]),
    ...checkWords(words),
  ];
}

/**
 * Tells whether a string is one emoji that shows in color, and that the
 * changelog formatter reads as a gitmoji.
 *
 * @param emoji - the string to check.
 * @returns whether it is.
 */
export function isGitmoji(emoji: string): boolean {
  return GITMOJI.test(emoji) && isQualified(emoji);
}

/**
 * Tells whether git wrote the message itself, or a rebase will fold the
 * commit into another, so the convention doesn't apply.
 *
 * @param message - the whole message.
 * @returns whether its first line is one of those.
 */
export function isGitSubject(message: string): boolean {
  return GIT_SUBJECT.test(message);
}

/**
 * Tells whether a string can be a scope.
 *
 * @param scope - the string to check.
 * @returns whether it's lowercase, with no space, comma or parenthesis.
 */
export function isScope(scope: string): boolean {
  return SCOPE.test(scope);
}

/**
 * Checks the emoji against those the type takes.
 *
 * @returns what to change, or nothing.
 */
function checkEmoji({
  emoji,
  emojis,
  type,
}: {
  /** The emoji or shortcode found, if any. */
  emoji: string | undefined;

  /** The emojis the type takes, at least one. */
  emojis: readonly string[];

  /** The type. */
  type: string;
}): string[] {
  const takes = `${type} takes ${listOf(emojis)}`;

  if (emoji === undefined) {
    return [`start the subject with the type's emoji: ${takes}`];
  }

  if (emoji.startsWith(":")) {
    return [`write the emoji itself, not ${emoji}: ${takes}`];
  }

  const match = emojis.find(
    (each) => withoutSelector(each) === withoutSelector(emoji)
  );

  if (match === undefined) {
    return [`${takes}, not ${emoji}`];
  }

  return isQualified(emoji)
    ? []
    : [
        `the ${match} is missing the invisible U+FE0F character that shows ` +
          `it in color; copy this one: ${match}`,
      ];
}

/**
 * Checks the scope is there, and is one the repo takes.
 *
 * @returns what to change, or nothing.
 */
function checkScope({
  scope,
  settings: { scopes },
  type,
}: {
  /** The scope found, if any. */
  scope: string | undefined;

  /** What the repo's messages may hold. */
  settings: CommitSettings;

  /** The type, for the message. */
  type: string;
}): string[] {
  if (scope === undefined || scope === "") {
    const example = scopes?.[0] ?? "api";

    return [`add a scope after the type, such as ${type}(${example})`];
  }

  if (!isScope(scope)) {
    return [
      `write the scope "${scope}" as one lowercase word, such as ` +
        "api or git-hooks",
    ];
  }

  if (
    scopes === undefined ||
    scopes.includes(scope) ||
    TOOL_SCOPES.includes(scope)
  ) {
    return [];
  }

  return [
    `"${scope}" isn't one of this repo's scopes: use ${listOf(scopes)}, or ` +
      "add it to jj-kit.commits.scopes in package.json",
  ];
}

/**
 * Checks the subject's own words.
 *
 * @param words - what follows the emoji.
 * @returns what to change, or nothing.
 */
function checkWords(words: string): string[] {
  if (words === "") {
    return ["write a subject after the emoji"];
  }

  // Never `toLocaleLowerCase`, whose answer depends on the machine.
  const lowercase = words.toLowerCase();

  return [
    ...(words === lowercase
      ? []
      : [`write the subject in lowercase: "${lowercase}"`]),
    ...(words.endsWith(".") ? ["end the subject with no period"] : []),
  ];
}

/**
 * Lists the emojis a type takes; the version PR's 🚀 joins them for
 * `chore(release)` alone.
 *
 * @returns the emojis, or none when the repo has no such type.
 */
function emojisFor({
  scope,
  settings,
  type,
}: {
  /** The scope found, if any. */
  scope: string | undefined;

  /** What the repo's messages may hold. */
  settings: CommitSettings;

  /** The type. */
  type: string;
}): readonly string[] {
  const emojis = settings.types.get(type) ?? [];

  return type === "chore" && scope === "release"
    ? [...emojis, RELEASE_EMOJI]
    : emojis;
}

/**
 * Tells whether an emoji shows in color, either fully qualified or with the
 * selector after one that doesn't need it, as in the table's `⚡️`.
 *
 * @param emoji - one gitmoji.
 * @returns whether it does.
 */
function isQualified(emoji: string): boolean {
  return emoji.includes(VARIATION_SELECTOR) || QUALIFIED_EMOJI.test(emoji);
}

/**
 * Tells whether a line can sit in a block of trailers: a trailer, or the
 * indented rest of the one above.
 *
 * @returns whether it can.
 */
function isTrailerLine({
  index,
  line,
}: {
  /** The line's place in its paragraph. */
  index: number;

  /** The line. */
  line: string;
}): boolean {
  return TRAILER.test(line) || (index > 0 && /^\s/u.test(line));
}

/**
 * Joins choices for a message.
 *
 * @param items - the choices.
 * @returns them as `a`, `a or b`, or `a, b or c`.
 */
function listOf(items: readonly string[]): string {
  return [items.slice(0, -1).join(", "), ...items.slice(-1)]
    .filter((part) => part !== "")
    .join(" or ");
}

/**
 * Drops an emoji's variation selectors, to compare two forms of it.
 *
 * @param emoji - the emoji.
 * @returns it without them.
 */
function withoutSelector(emoji: string): string {
  return emoji.replaceAll(VARIATION_SELECTOR, "");
}
