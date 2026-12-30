import type { StagedFile } from "./staged.ts";

import {
  type EslintMessage,
  type EslintRun,
  reportFailure,
  reportFormattedFailure,
  reportProblems,
  runEslint,
} from "./eslint.ts";
import { git, runCommand } from "./process.ts";

/** What checking a partially staged file's staged copy found. */
export type StagedCopy = {
  /** The staged copy after the tools' fixes, only when they changed it. */
  fixed?: Buffer;

  /** Whether every tool passed, with nothing left to fix by hand. */
  isClean: boolean;
};

/** What `prettier --file-info` prints. */
type PrettierFileInfo = {
  /** Whether `.prettierignore` or `.gitignore` excludes the file. */
  ignored: boolean;

  /** The parser Prettier would use, or `null` for a file it can't format. */
  inferredParser: null | string;
};

/**
 * Runs ESLint and Prettier over a file's staged copy, read from the index
 * rather than the disk, so unstaged changes neither hide a problem nor end
 * up in the commit.
 *
 * - The copy is read through the file's `.gitattributes` filters, so the
 *   tools see the same text as on disk.
 *
 * - Each tool takes the path in its flag's `=` form, since `--` doesn't
 *   cover a flag's value and a name such as `-dash.js` would read as a flag.
 *
 * - Both run once more when Prettier changed the text ESLint left, since
 *   ESLint pads a statement only once Prettier has wrapped it, and Prettier
 *   tidies what that fix adds.
 *
 * - A file okf fixed starts from okf's text, but the result is compared with
 *   the staged copy, so a fix only okf made isn't lost.
 *
 * @returns whether the tools passed, and the fixed copy if they changed it.
 */
export function fixStagedCopy({
  env,
  eslint,
  file,
  okfText,
  prettier,
  root,
}: {
  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** ESLint's command, or `undefined` when it doesn't run. */
  eslint: string | undefined;

  /** The staged file. */
  file: StagedFile;

  /** The file's text after okf's fixes, or `undefined` when it had none. */
  okfText: Buffer | undefined;

  /** Prettier's command. */
  prettier: string;

  /** The repo root, where the tools look for their configs. */
  root: string;
}): StagedCopy {
  const original = git({
    args: ["cat-file", "--filters", `--path=${file.path}`, file.sha],
    cwd: root,
    env,
  });

  const input = okfText ?? original;

  if (eslint === undefined) {
    const text = formatCopy({
      env,
      filePath: file.path,
      input,
      isKnownFormattable: false,
      prettier,
      root,
    });

    return text === undefined
      ? { isClean: false }
      : withFix({ original, text });
  }

  // Kept under its own name, since a function declaration forgets that the
  // check above ruled `undefined` out.
  const command = eslint;

  /**
   * Runs ESLint on a text as though it were the staged file's.
   *
   * @returns what it reported.
   */
  function lint({
    isFixing,
    text,
  }: {
    /** Whether ESLint fixes what it can. */
    isFixing: boolean;

    /** The text to lint. */
    text: Buffer;
  }): EslintRun {
    return runEslint({
      args: [
        "--stdin",

        // The path follows `=`, since `--` doesn't cover a flag's value.
        `--stdin-filename=${file.path}`,
        ...(isFixing ? ["--fix-dry-run"] : []),
      ],
      env,
      eslint: command,
      input: text,
      root,
    });
  }

  let messages: readonly EslintMessage[] = [];
  let text = input;

  for (const isRepeat of [false, true]) {
    const { results, status } = lint({ isFixing: true, text });

    if (status > 1) {
      return { isClean: false };
    }

    // An ignored file, or one no config matches, gets no result.
    const [result] = results;

    if (result !== undefined && result.errorCount > 0) {
      if (isRepeat) {
        reportFormattedFailure({
          filePath: file.path,
          messages: result.messages,
        });
      } else {
        // Neither ESLint's nor okf's fixed text has the staged copy's line
        // numbers, so the errors shown come from another run over that copy.
        reportFailure({
          filePath: file.path,
          fixed: result.messages,
          unfixed: lint({ isFixing: false, text: original }).results.flatMap(
            ({ messages: unfixed }) => unfixed
          ),
        });
      }

      return { isClean: false };
    }

    messages = result?.messages ?? [];

    const linted =
      result?.output === undefined ? text : Buffer.from(result.output);

    const formatted = formatCopy({
      env,
      filePath: file.path,
      input: linted,
      isKnownFormattable: isRepeat,
      prettier,
      root,
    });

    if (formatted === undefined) {
      return { isClean: false };
    }

    text = formatted;

    // Only what Prettier changed can give ESLint something new to fix.
    if (result === undefined || formatted.equals(linted)) {
      break;
    }
  }

  reportProblems({ filePath: file.path, messages });

  return withFix({ original, text });
}

/**
 * Formats a file's text with Prettier.
 *
 * @returns the formatted text, the same text for a file Prettier leaves
 *   alone, or `undefined` when Prettier failed, after its own error.
 */
function formatCopy({
  env,
  filePath,
  input,
  isKnownFormattable,
  prettier,
  root,
}: {
  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** The file's path from the repo root. */
  filePath: string;

  /** The text to format. */
  input: Buffer;

  /** Whether Prettier already changed the file, so it has a parser for it. */
  isKnownFormattable: boolean;

  /** Prettier's command. */
  prettier: string;

  /** The repo root, where Prettier looks for its config. */
  root: string;
}): Buffer | undefined {
  if (!isKnownFormattable) {
    const info = runCommand({
      args: [prettier, `--file-info=${filePath}`],
      command: process.execPath,
      cwd: root,
      env,
    });

    // A failed `--file-info` prints no JSON, so the parse throws and the
    // commit stops, after Prettier's own error.
    const { ignored: isIgnored, inferredParser } = JSON.parse(
      info.stdout.toString("utf8")
    ) as PrettierFileInfo;

    // Prettier prints nothing on stdin for a file it has no parser for, so
    // that output would empty the file.
    if (isIgnored || inferredParser === null) {
      return input;
    }
  }

  const { status, stdout } = runCommand({
    args: [prettier, `--stdin-filepath=${filePath}`],
    command: process.execPath,
    cwd: root,
    env,
    input,
  });

  return status === 0 ? stdout : undefined;
}

/**
 * Reports a clean run, with the fixed copy when the tools changed it.
 *
 * @returns the result for {@link fixStagedCopy}.
 */
function withFix({
  original,
  text,
}: {
  /** The staged copy as it was read. */
  original: Buffer;

  /** The copy the tools left. */
  text: Buffer;
}): StagedCopy {
  return text.equals(original)
    ? { isClean: true }
    : { fixed: text, isClean: true };
}
