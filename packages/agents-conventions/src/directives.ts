import { type KitComment, PREFIX } from "./comments.ts";
import { SECTIONS } from "./conventions.ts";
import { ConventionsError } from "./errors.ts";

/** The kit's comments in a file, read. */
export type Directives = {
  /** Where the block sits, or nothing before the first run. */
  block: BlockRange | undefined;

  /** Each rule or section switched off, in the file's order. */
  off: OffRule[];
};

/** A rule or section a repo switches off. */
export type OffRule = {
  /** The name, `<section>` or `<section>/<rule>`. */
  name: string;

  /** Why the repo switches it off. */
  reason: string;
};

/** The offsets the block's text sits between. */
type BlockRange = {
  /** The offset of the end marker. */
  end: number;

  /** The offset right after the start marker. */
  start: number;
};

/** An `off` comment and what it says. */
type OffComment = {
  /** The comment. */
  comment: KitComment;

  /** What it switches off. */
  rule: OffRule;
};

/** The comment that opens the block. */
export const START_MARKER = "<!-- jj-kit-conventions:start -->";

/** The comment that closes the block. */
export const END_MARKER = "<!-- jj-kit-conventions:end -->";

/** How to write an `off` comment. */
const OFF_FORM = `<!-- ${PREFIX}:off <section>/<rule>: <reason> -->`;

/** The word that opens an `off` comment's text, after the prefix. */
const OFF = "off";

/** The slash in a rule's name, with the space a line break there leaves. */
const SLASH = / ?\/ ?/gu;

/** Every name an `off` comment may give. */
const NAMES: ReadonlySet<string> = new Set(
  SECTIONS.flatMap(({ name, rules }) => [
    name,
    ...rules.map((rule) => `${name}/${rule.name}`),
  ])
);

/**
 * Reads what the kit's comments in a file say.
 *
 * @param comments - The comments, in order.
 * @returns The block's place, and what the repo switches off.
 * @throws {@link ConventionsError} When a comment is misspelled, misplaced or
 *   repeated.
 */
export function readDirectives(comments: readonly KitComment[]): Directives {
  const ends: KitComment[] = [];
  const starts: KitComment[] = [];
  const offs: OffComment[] = [];

  for (const comment of comments) {
    const [, command] = splitAtColon(comment.body);

    if (command === OFF || command.startsWith(`${OFF} `)) {
      offs.push({ comment, rule: readOff(command.slice(OFF.length)) });
    } else if (command === "start") {
      starts.push(comment);
    } else if (command === "end") {
      ends.push(comment);
    } else {
      throw new ConventionsError(
        `has <!-- ${comment.body} -->, which isn't ${START_MARKER}, ` +
          `${END_MARKER} or ${OFF_FORM}`
      );
    }
  }

  const block = readBlock({ ends, starts });
  const off = offs.map(({ rule }) => rule);

  for (const { comment, rule } of offs) {
    if (
      block !== undefined &&
      comment.start >= block.start &&
      comment.start < block.end
    ) {
      throw new ConventionsError(
        `switches ${rule.name} off inside the shared block, which is ` +
          `rewritten; move the comment outside it`
      );
    }
  }

  checkRepeats(off);

  return { block, off };
}

/**
 * Checks that nothing is switched off twice, by its own name or its section's.
 *
 * @param off - What the repo switches off.
 * @throws {@link ConventionsError} On a repeat.
 */
function checkRepeats(off: readonly OffRule[]): void {
  const names = off.map(({ name }) => name);

  for (const [index, name] of names.entries()) {
    if (names.indexOf(name) !== index) {
      throw new ConventionsError(`switches ${name} off twice`);
    }

    const section = names.find((other) => name.startsWith(`${other}/`));

    if (section !== undefined) {
      throw new ConventionsError(
        `switches ${name} off, though all of ${section} is off`
      );
    }
  }
}

/**
 * Finds the block between its markers.
 *
 * @returns Its offsets, or nothing with no markers.
 * @throws {@link ConventionsError} When the markers aren't one pair in order.
 */
function readBlock({
  ends,
  starts,
}: {
  /** Each end marker. */
  ends: readonly KitComment[];

  /** Each start marker. */
  starts: readonly KitComment[];
}): BlockRange | undefined {
  const [end] = ends;
  const [start] = starts;

  if (start === undefined && end === undefined) {
    return undefined;
  }

  if (
    start === undefined ||
    end === undefined ||
    starts.length > 1 ||
    ends.length > 1 ||
    start.start > end.start
  ) {
    throw new ConventionsError(
      `needs one ${START_MARKER} and then one ${END_MARKER}`
    );
  }

  return { end: end.start, start: start.end };
}

/**
 * Reads what follows `off` in a comment.
 *
 * @param rest - The text, each run of whitespace as one space.
 * @returns The name and the reason.
 * @throws {@link ConventionsError} When the name is unknown or there's no
 *   reason.
 */
function readOff(rest: string): OffRule {
  const [written, reason] = splitAtColon(rest);
  const name = written.replace(SLASH, "/");

  if (reason === "") {
    throw new ConventionsError(
      `has an off comment${name === "" ? "" : ` for ${name}`} with no ` +
        `reason; write it as ${OFF_FORM}`
    );
  }

  if (!NAMES.has(name)) {
    throw new ConventionsError(
      `switches off "${name}", which isn't a shared rule or section; ` +
        `--list prints every name`
    );
  }

  return { name, reason };
}

/**
 * Splits a text at its first colon.
 *
 * @param text - The text.
 * @returns The text before it and after it, trimmed; the second is empty with
 *   no colon.
 */
function splitAtColon(text: string): [before: string, after: string] {
  const colon = text.indexOf(":");

  return colon === -1
    ? [text.trim(), ""]
    : [text.slice(0, colon).trim(), text.slice(colon + 1).trim()];
}
