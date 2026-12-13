import { BadgeError } from "./errors.ts";

/** Where a README's row goes, and the row it holds now. */
export type Placement = {
  /** The badge lines between the markers now, or none before the first run. */
  current: string[] | undefined;

  /** The README with the given row in place, in its own line endings. */
  render: (row: readonly string[]) => string;
};

/** The line that opens the generated row. */
export const START_MARKER = "<!-- jj-kit-badges:start -->";

/** The line that closes the generated row. */
export const END_MARKER = "<!-- jj-kit-badges:end -->";

/** A code fence line: its character, run length and what follows the run. */
type Fence = {
  /** The fence's character, a backtick or a tilde. */
  character: string;

  /** How many of it open or close the fence. */
  length: number;

  /** The text after the run, such as an info string. */
  rest: string;
};

/** A README line and the line ending after it, empty on the last line. */
type Line = {
  /** The line ending, `\n`, `\r\n` or empty. */
  ending: string;

  /** The line's text. */
  text: string;
};

/** A badge's image: alt text, then a shields.io URL with no space or `)`. */
const BADGE_IMAGE = String.raw`!\[[^\]]*\]\(https://img\.shields\.io/[^\s)]*\)`;

/** A badge's link target, with no space or `)`, and an optional title. */
const BADGE_TARGET = String.raw`\([^\s)]*(?:\s+"[^"]*")?\)`;

/** One whole shields.io badge: its image inside a link. */
const BADGE = String.raw`\[${BADGE_IMAGE}\]${BADGE_TARGET}`;

/** A hand badge line the first run replaces: whole badges, space-separated. */
const BADGE_LINE = new RegExp(String.raw`^${BADGE}(?:\s+${BADGE})*\s*$`, "u");

/** The fewest characters a fence takes. */
const FENCE_MIN_LENGTH = 3;

/** Up to three spaces of indent, which still leave a fence a fence. */
const FENCE_INDENT = /^ {0,3}/u;

/** The place right after each line ending, where the text splits. */
const AFTER_LINE_ENDING = /(?<=\n)/u;

/** The line ending at the end of a piece of text. */
const LINE_ENDING = /\r?\n$/u;

/** A level-one ATX heading, after an optional byte order mark. */
const TITLE = /^\uFEFF?# /u;

/**
 * Finds where a README's badge row goes.
 *
 * - With one marker pair, the row is the lines between them.
 *
 * - With none, it goes right under the `#` title, replacing a run of hand
 *   shields.io badge lines there, so the first run turns a hand row into the
 *   generated one.
 *
 * - Markers and a title inside a code fence don't count, and a marker must be
 *   its whole line, but for trailing spaces.
 *
 * - Every line it keeps keeps its own line ending; the lines it writes take
 *   the title's, or `\n` when the title ends the file.
 *
 * @param text - The README's text.
 * @returns The current row and a function that writes the new one.
 * @throws {@link BadgeError} With no title, or markers other than one pair
 *   in order.
 */
export function placeRow(text: string): Placement {
  const lines = splitLines(text);
  const { ends, eol, starts, title } = scan(lines);

  if (title === undefined) {
    throw new BadgeError(`has no "# " title to put the row under`);
  }

  const [start] = starts;
  const [end] = ends;

  if (start === undefined && end === undefined) {
    return placeUnderTitle({ eol, lines, title });
  }

  if (
    starts.length !== 1 ||
    ends.length !== 1 ||
    start === undefined ||
    end === undefined ||
    start > end
  ) {
    throw new BadgeError(
      `needs one ${START_MARKER} line and then one ${END_MARKER} ` +
        `line, outside code fences`
    );
  }

  return {
    current: lines
      .slice(start + 1, end)
      .map((line) => line.text)
      .filter((text) => text.trim() !== ""),
    render: (row) =>
      joinLines([
        ...lines.slice(0, start + 1),
        ...written({ eol, texts: surround(row) }),
        ...lines.slice(end),
      ]),
  };
}

/**
 * Writes lines back as text, each followed by its own line ending.
 *
 * @param lines - The lines.
 * @returns The text.
 */
function joinLines(lines: readonly Line[]): string {
  return lines.map((line) => line.text + line.ending).join("");
}

/**
 * Places a first row under the title, replacing a run of shields.io badge
 * lines that follows it.
 *
 * - A run with no shields.io badge, such as a logo alone, stays below the
 *   row.
 *
 * - A run that mixes them with another image link, such as GitHub's own
 *   `badge.svg` or a logo on a badge's line, fails the command, since
 *   replacing it could lose that link and keeping it would leave two rows.
 *
 * @returns The placement, with no current row.
 * @throws {@link BadgeError} When the run holds another image link.
 */
function placeUnderTitle({
  eol,
  lines,
  title,
}: {
  /** The line ending the written lines take. */
  eol: string;

  /** The README's lines. */
  lines: Line[];

  /** The title's line index. */
  title: number;
}): Placement {
  const texts = lines.map((line) => line.text);
  const first = skipBlank({ from: title + 1, lines: texts });
  let end = first;

  while (texts[end]?.startsWith("[![") === true) {
    end += 1;
  }

  const run = texts.slice(first, end);
  const badges = run.filter((text) => BADGE_LINE.test(text)).length;

  if (badges > 0 && badges < run.length) {
    throw new BadgeError(
      `has an image link among the badges under its title that isn't one ` +
        `whole shields.io badge; put the ${START_MARKER} and ${END_MARKER} ` +
        `lines where the row goes`
    );
  }

  const rest = badges === 0 ? first : skipBlank({ from: end, lines: texts });

  const head = lines.slice(0, title + 1).map((line) => ({
    ending: line.ending || eol,
    text: line.text,
  }));

  return {
    current: undefined,
    render: (row) =>
      joinLines([
        ...head,
        ...written({
          eol,
          texts: [
            "",
            START_MARKER,
            ...surround(row),
            END_MARKER,
            ...(rest < lines.length ? [""] : []),
          ],
        }),
        ...lines.slice(rest),
      ]),
  };
}

/**
 * Reads a line as a code fence's opening or closing line.
 *
 * @param line - The line.
 * @returns The fence, or nothing when the line isn't one.
 */
function readFence(line: string): Fence | undefined {
  const unindented = line.replace(FENCE_INDENT, "");
  const [character] = unindented;

  if (character !== "`" && character !== "~") {
    return undefined;
  }

  let length = 0;

  while (unindented[length] === character) {
    length += 1;
  }

  const rest = unindented.slice(length);

  // CommonMark reads a backtick run followed by a backtick as inline code.
  if (length < FENCE_MIN_LENGTH || (character === "`" && rest.includes("`"))) {
    return undefined;
  }

  return { character, length, rest };
}

/**
 * Finds the title and the markers, skipping code fences.
 *
 * @param lines - The README's lines.
 * @returns The line indexes of each marker, and of the first title, with the
 *   line ending written lines take.
 */
function scan(lines: readonly Line[]): {
  /** Each end marker's line. */
  ends: number[];

  /** The title's line ending, or `\n` when the title ends the file. */
  eol: string;

  /** Each start marker's line. */
  starts: number[];

  /** The first `# ` title's line. */
  title: number | undefined;
} {
  const ends: number[] = [];
  const starts: number[] = [];
  let eol = "\n";
  let fence: Fence | undefined;
  let title: number | undefined;

  for (const [index, { ending, text: line }] of lines.entries()) {
    const found = readFence(line);

    if (fence !== undefined) {
      if (
        found?.character === fence.character &&
        found.length >= fence.length &&
        found.rest.trim() === ""
      ) {
        fence = undefined;
      }
    } else if (found !== undefined) {
      fence = found;
    } else if (line.trimEnd() === START_MARKER) {
      starts.push(index);
    } else if (line.trimEnd() === END_MARKER) {
      ends.push(index);
    } else if (title === undefined && TITLE.test(line)) {
      title = index;
      eol = ending === "" ? eol : ending;
    }
  }

  return { ends, eol, starts, title };
}

/**
 * Finds the first line at or after `from` that isn't blank.
 *
 * @returns Its index, or the line count when the rest is blank.
 */
function skipBlank({
  from,
  lines,
}: {
  /** The first line to look at. */
  from: number;

  /** The README's lines. */
  lines: readonly string[];
}): number {
  let index = from;

  while (index < lines.length && lines[index]?.trim() === "") {
    index += 1;
  }

  return index;
}

/**
 * Splits a README into lines, each with the line ending after it.
 *
 * @param text - The README's text.
 * @returns The lines, the last with an empty ending.
 */
function splitLines(text: string): Line[] {
  return text.split(AFTER_LINE_ENDING).map((piece) => {
    const ending = LINE_ENDING.exec(piece)?.[0] ?? "";

    return { ending, text: piece.slice(0, piece.length - ending.length) };
  });
}

/**
 * Puts a blank line on each side of the row, the shape Prettier keeps.
 *
 * - An empty row is one blank line, which Prettier collapses two to.
 *
 * @param row - The badge lines.
 * @returns The lines to put between the markers.
 */
function surround(row: readonly string[]): string[] {
  return row.length === 0 ? [""] : ["", ...row, ""];
}

/**
 * Makes the lines the command writes, each ending in the given line ending.
 *
 * @returns The lines.
 */
function written({
  eol,
  texts,
}: {
  /** The line ending each takes. */
  eol: string;

  /** The lines' text. */
  texts: readonly string[];
}): Line[] {
  return texts.map((text) => ({ ending: eol, text }));
}
