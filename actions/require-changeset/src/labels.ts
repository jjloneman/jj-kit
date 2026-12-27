/*
 * Finds a changeset whose summary opens with a label written by hand, such
 * as `✨ **git-hooks:**`.
 *
 * - The kit's changelog formatter adds the gitmoji, the scope and
 *   `**Breaking:**` to each line itself, from the subject of the commit that
 *   added the changeset, so a summary that writes one shows it twice.
 *
 * - Only a repo whose Changesets config names that formatter is checked,
 *   since under another one a hand-written label is the only label a line
 *   gets.
 */

import path from "node:path";

import type { Changeset } from "../../lib/src/release-plan.ts";

/** The kit's changelog formatter, as a Changesets config names it. */
export const KIT_FORMATTER = "@jjloneman/jj-kit-changesets-changelog";

/**
 * One pictograph, with an optional skin tone and variation selector.
 *
 * - A copy of the formatter's own, in
 *   `packages/changesets-changelog/src/index.ts`, since importing it would
 *   release this action with every release of that package;
 *   `labels.agreement.test.ts` holds the two together.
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

/**
 * The spaces and tabs between a label's parts, never a line break, so a
 * label stays on the summary's first line.
 */
const GAP_SOURCE = String.raw`[ \t]*`;

/** One gitmoji or several, with or without spaces between them. */
const GITMOJI_RUN_SOURCE =
  GITMOJI_SOURCE + String.raw`(?:${GAP_SOURCE}${GITMOJI_SOURCE})*`;

/**
 * Bold text that ends in a colon, inside the bold as the formatter writes
 * it, `**scope:**`, or right after it, `**scope**:`.
 *
 * - The bold may hold a backslash escape, since the formatter escapes a
 *   scope's Markdown, so a `*` scope comes out as `**\*:**`.
 *
 * - A backslash matches only as an escape's first character, never as plain
 *   text too, or a run of them would be tried every way and stall the check.
 *
 * - The colon inside the bold may be escaped, `**scope\:**`, which Markdown
 *   shows as the same label.
 */
const BOLD_LABEL_SOURCE = String.raw`\*\*(?:\\.|[^*\\\n])+(?:\\?:\*\*|\*\*:)`;

/**
 * A label at the very start of a summary: gitmoji, a bold label, or gitmoji
 * then a bold label.
 *
 * - The match ends at the label, so a gitmoji alone takes no space after it.
 */
const LABEL_PATTERN = new RegExp(
  String.raw`^(?:${GITMOJI_RUN_SOURCE}(?:${GAP_SOURCE}${BOLD_LABEL_SOURCE})?` +
    String.raw`|${BOLD_LABEL_SOURCE})`,
  "u"
);

/** The folder a Changesets config resolves a relative `changelog` from. */
const CHANGESET_FOLDER = ".changeset";

/**
 * Finds the label a summary opens with.
 *
 * - Changesets trims a summary before the action reads it, so the label is
 *   looked for at its first character.
 *
 * @param summary - the changeset's summary.
 * @returns the label, such as `✨ **git-hooks:**`, or `undefined` when the
 *   summary opens with none.
 */
export function findLabel(summary: string): string | undefined {
  return LABEL_PATTERN.exec(summary)?.[0];
}

/**
 * Lists an error for each changeset whose summary opens with a label.
 *
 * @param changesets - the changesets the PR added or edited.
 * @returns the errors, each naming its file and the text to delete.
 */
export function findLabelErrors(changesets: readonly Changeset[]): string[] {
  return changesets.flatMap(({ id, summary }) => {
    const label = findLabel(summary);

    return label === undefined
      ? []
      : [
          `\`${CHANGESET_FOLDER}/${id}.md\`'s summary opens with ` +
            `\`${label}\`. Delete that: the changelog formatter adds the ` +
            "gitmoji, the scope and `**Breaking:**` itself, from the subject " +
            "of the commit that adds the changeset, the PR's title when " +
            "it's squash-merged, where a `!` marks a breaking change.",
        ];
  });
}

/**
 * Decides whether a Changesets config's `changelog` names the kit's
 * formatter.
 *
 * - A package name matches alone or with a file inside it, such as
 *   `<name>/dist/index.js`.
 *
 * - A relative path, as jj-kit's own config uses for the formatter's source,
 *   matches when the nearest `package.json` above the file it names, inside
 *   the repo, has the formatter's name.
 *
 * - Anything else reads as another formatter: an absolute path, an alias, a
 *   path that leads out of the repo or to no `package.json`, or a
 *   `package.json` that doesn't parse.
 *
 * @returns whether the formatter is the kit's.
 */
export function isKitFormatter({
  formatter,
  readFile,
  root,
}: {
  /** The module `changelog` names, a package name or a path. */
  formatter: string;

  /** Reads a file's text, or gives `undefined` when it can't be read. */
  readFile: (file: string) => string | undefined;

  /** The repo's root, an absolute path. */
  root: string;
}): boolean {
  if (
    formatter === KIT_FORMATTER ||
    formatter.startsWith(`${KIT_FORMATTER}/`)
  ) {
    return true;
  }

  if (!formatter.startsWith("./") && !formatter.startsWith("../")) {
    return false;
  }

  let folder = path.dirname(path.resolve(root, CHANGESET_FOLDER, formatter));

  while (isInside({ folder, root })) {
    const text = readFile(path.join(folder, "package.json"));

    if (text !== undefined) {
      return isKitManifest(text);
    }

    folder = path.dirname(folder);
  }

  return false;
}

/**
 * Decides whether a folder is the repo's root or inside it.
 *
 * @returns whether the path from the root to the folder never leaves it.
 */
function isInside({
  folder,
  root,
}: {
  /** The folder, an absolute path. */
  folder: string;

  /** The repo's root, an absolute path. */
  root: string;
}): boolean {
  const relative = path.relative(root, folder);

  return relative !== ".." && !relative.startsWith(`..${path.sep}`);
}

/**
 * Decides whether a `package.json` is the kit's formatter's.
 *
 * @param text - the manifest's text.
 * @returns whether it parses and has the formatter's name.
 */
function isKitManifest(text: string): boolean {
  let manifest: unknown;

  try {
    manifest = JSON.parse(text);
  } catch {
    return false;
  }

  return (
    typeof manifest === "object" &&
    manifest !== null &&
    "name" in manifest &&
    manifest.name === KIT_FORMATTER
  );
}
