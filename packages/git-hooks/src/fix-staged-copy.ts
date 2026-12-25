import type { StagedFile } from "./staged.ts";

import {
  type EslintRun,
  reportFailure,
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
  let text = input;

  if (eslint !== undefined) {
    // The path follows `=`, since `--` doesn't cover a flag's value.
    const lint = (isFixing: boolean): EslintRun =>
      runEslint({
        args: [
          "--stdin",
          `--stdin-filename=${file.path}`,
          ...(isFixing ? ["--fix-dry-run"] : []),
        ],
        env,
        eslint,
        input: isFixing ? input : original,
        root,
      });

    const { results, status } = lint(true);

    if (status > 1) {
      return { isClean: false };
    }

    // An ignored file, or one no config matches, gets no result.
    const [result] = results;

    if (result !== undefined && result.errorCount > 0) {
      // Neither ESLint's nor okf's fixed text has the staged copy's line
      // numbers, so the errors shown come from a second run over that copy.
      reportFailure({
        filePath: file.path,
        fixed: result.messages,
        unfixed: lint(false).results.flatMap(({ messages }) => messages),
      });

      return { isClean: false };
    }

    if (result !== undefined) {
      reportProblems({ filePath: file.path, messages: result.messages });

      if (result.output !== undefined) {
        text = Buffer.from(result.output);
      }
    }
  }

  const info = runCommand({
    args: [prettier, `--file-info=${file.path}`],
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
    return withFix({ original, text });
  }

  const formatted = runCommand({
    args: [prettier, `--stdin-filepath=${file.path}`],
    command: process.execPath,
    cwd: root,
    env,
    input: text,
  });

  return formatted.status === 0
    ? withFix({ original, text: formatted.stdout })
    : { isClean: false };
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
