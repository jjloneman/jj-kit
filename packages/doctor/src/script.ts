import type { Settings } from "./repo.ts";

/** What a `package.json` script runs, as far as it can be followed. */
export type Reading = {
  /**
   * Each command that runs, as its words without the quotes, and whose failure
   * fails the script.
   *
   * @example [["eslint", "."], ["tsc"]]
   */
  commands: string[][];

  /** The scripts it goes through, itself first. */
  scripts: string[];

  /**
   * What couldn't be followed, each a script's name or a `pnpm` call.
   *
   * @example ["lint", "pnpm -r typecheck"]
   */
  unread: string[];
};

/** A backslash and the character it makes plain. */
const ESCAPED = String.raw`\\[^\n]`;

/** Text in single quotes, which holds no escapes. */
const SINGLE_QUOTED = "'[^']*'";

/**
 * Text in double quotes.
 *
 * - `$(…)` and `${…}` may hold no quotes, brackets or escapes of their own,
 *   since a quote inside one doesn't end the text around it.
 */
const DOUBLE_QUOTED = [
  '"(?:',
  [
    String.raw`[^"\\$\x60]`,
    ESCAPED,
    String.raw`\$\([^"'()\\\x60]*\)`,
    String.raw`\$\{[^"'{}\\\x60]*\}`,
    String.raw`\$(?![({])`,
  ].join("|"),
  ')*"',
].join("");

/** A character that means nothing to the shell, outside quotes. */
const PLAIN = String.raw`[^\s"'\\\x60$;|&<>()]`;

/** A piece of a word: plain, escaped or quoted. */
const PIECE = [PLAIN, ESCAPED, SINGLE_QUOTED, DOUBLE_QUOTED].join("|");

/** The next space, `&&` or word; a word that opens with `#` is a comment. */
const TOKEN = new RegExp(`[ \\t]+|&&|(?!#)(?:${PIECE})+`, "uy");

/** Each quoted or escaped piece of a word. */
const QUOTED = new RegExp(`${ESCAPED}|${SINGLE_QUOTED}|${DOUBLE_QUOTED}`, "gu");

/** An escape that works inside double quotes; any other keeps its backslash. */
const DOUBLE_QUOTED_ESCAPE = /\\(?<char>["$\\`])/gu;

/** A variable set for one command, such as `NODE_ENV=test`. */
const ASSIGNMENT = /^\w+=/u;

/**
 * A program's name that the shell runs as written, or `[`, its test command.
 *
 * - Any other could be `!`, or a pattern such as `{exit,0}`, which bash reads
 *   as `exit 0`. It's empty for a command that only sets variables.
 */
const PROGRAM = /^(?:[\w@./:+-]*|\[)$/u;

/**
 * The shell's own commands that change what the rest of a script does, so
 * nothing in it is sure to run as written.
 *
 * - Most can end it early with a pass, or run text this can't see, and `time`
 *   can run any of the others.
 *
 * - After `cd` or `pushd`, `pnpm <script>` can run another package's script.
 */
const SHELL_COMMANDS = [
  ".",
  "builtin",
  "cd",
  "command",
  "eval",
  "exec",
  "exit",
  "pushd",
  "return",
  "set",
  "source",
  "time",
  "trap",
];

/**
 * The most scripts followed from one, far past any real chain, so that scripts
 * that call each other in a loop still come to an end.
 */
const MAX_SCRIPTS = 500;

/**
 * Follows a script through the scripts it calls, down to the programs it runs.
 *
 * - It reads only commands joined by `&&`, where a pass means every one of
 *   them ran and passed, and counts nothing from a script that holds anything
 *   else, such as `;`, `|` or `$(…)`.
 *
 * - It runs nothing.
 *
 * @returns What the script runs, and what couldn't be followed.
 */
export function readScript({
  name,
  scripts,
}: {
  /** The script's name. */
  name: string;

  /** The `scripts` of the `package.json` that holds it. */
  scripts: Settings;
}): Reading {
  const reading: Reading = { commands: [], scripts: [], unread: [] };

  follow({ args: [], name, reading, scripts });

  return reading;
}

/**
 * Splits a script into its commands, when `&&` is all that joins them.
 *
 * @param text - The script.
 * @returns Each command's words, or nothing when the script holds anything
 *   else.
 */
export function splitChain(text: string): string[][] | undefined {
  const commands: string[][] = [[]];
  let end = 0;

  for (const [token] of text.matchAll(new RegExp(TOKEN, "guy"))) {
    end += token.length;

    if (token === "&&") {
      commands.push([]);
    } else if (token.trim() !== "") {
      commands.at(-1)?.push(unquote(token));
    }
  }

  return end === text.length && commands.every((words) => words.length > 0)
    ? commands
    : undefined;
}

/**
 * Finds what a command really runs, through `pnpm`.
 *
 * @returns The script it calls with its arguments, or with no script the
 *   program's own words; nothing for a form of `pnpm` this doesn't follow.
 */
function findCalled({
  scripts,
  words,
}: {
  /** Every script. */
  scripts: Settings;

  /** The command. */
  words: string[];
}): { script?: string; words: string[] } | undefined {
  if (words[0] !== "pnpm") {
    return { words };
  }

  const isExec = words[1] === "exec";
  const isRun = words[1] === "run";
  const [name = "", ...args] = words.slice(isExec || isRun ? 2 : 1);

  // A flag before the name can change which package runs, or run nothing.
  if (name === "" || name.startsWith("-")) {
    return undefined;
  }

  if (!isExec && Object.hasOwn(scripts, name)) {
    return { script: name, words: args };
  }

  return isRun ? undefined : { words: [name, ...args] };
}

/** Reads one script into a reading, and each script it calls in turn. */
function follow({
  args,
  name,
  reading,
  scripts,
}: {
  /** The arguments it's called with, which go to its last command. */
  args: string[];

  /** Its name. */
  name: string;

  /** The reading to add to. */
  reading: Reading;

  /** Every script. */
  scripts: Settings;
}): void {
  const text = scripts[name];
  const chain = typeof text === "string" ? splitChain(text) : undefined;

  chain?.at(-1)?.push(...args);

  const commands = chain?.map((line) => {
    const start = line.findIndex((word) => !ASSIGNMENT.test(word));

    return start === -1 ? [] : line.slice(start);
  });

  if (
    commands === undefined ||
    commands.some(
      ([program = ""]) =>
        !PROGRAM.test(program) || SHELL_COMMANDS.includes(program)
    ) ||
    reading.scripts.length >= MAX_SCRIPTS
  ) {
    reading.unread.push(name);

    return;
  }

  reading.scripts.push(name);

  for (const words of commands) {
    const called = findCalled({ scripts, words });

    if (called === undefined) {
      reading.unread.push(words.join(" "));
    } else if (called.script === undefined) {
      reading.commands.push(called.words);
    } else {
      follow({ args: called.words, name: called.script, reading, scripts });
    }
  }
}

/**
 * Takes a word's quotes and escapes off, as the shell does.
 *
 * @param word - The word as written.
 * @returns The word.
 */
function unquote(word: string): string {
  return word.replaceAll(QUOTED, (piece) => {
    if (piece.startsWith("\\")) {
      return piece.slice(1);
    }

    const inner = piece.slice(1, -1);

    return piece.startsWith("'")
      ? inner
      : inner.replaceAll(DOUBLE_QUOTED_ESCAPE, "$<char>");
  });
}
