import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

import { DoctorError, messageOf } from "./errors.ts";
import { formatReport } from "./format.ts";
import { readIgnores } from "./ignores.ts";
import { inspect } from "./inspect.ts";
import { findRoot, loadRepo } from "./repo.ts";
import { fetchTags, type TagsResult } from "./tags.ts";
import { compareVersions, sortVersions } from "./version.ts";

/** What the command reads and where it prints. */
export type RunOptions = {
  /** The arguments after the command's name. */
  argv: string[];

  /** The folder to find the repo from. */
  cwd: string;

  /** The command's environment, which finds git. */
  env: NodeJS.ProcessEnv;

  /** Reads the kit's releases, from GitHub unless given. */
  readTags?: (options: { env: NodeJS.ProcessEnv }) => TagsResult;

  /** Prints to standard error. */
  stderr: (text: string) => void;

  /** Prints to standard output. */
  stdout: (text: string) => void;
};

/** The command's name, which opens each message. */
const COMMAND = "jj-kit-doctor";

/** How to run the command, printed after a bad argument. */
const USAGE = `usage: ${COMMAND} [--check] [--json] [--private]`;

/** The kit's own repo, by its root package's name. */
const KIT = "jj-kit";

/** This package's manifest in the kit's own repo, which no other repo has. */
const KIT_SOURCE = "packages/doctor/package.json";

/**
 * The exit code when the report was printed: whatever it says without
 * `--check`, and with nothing failing under it.
 */
const EXIT_OK = 0;

/**
 * The exit code under `--check` when a piece is missing, an ignore rule needs
 * something or can't be checked, the `check` script isn't seen to run a gate,
 * a git hook needs something, or a skip is wrong.
 */
const EXIT_FAILED = 1;

/** The exit code for a bad argument or a repo that can't be read. */
const EXIT_ERROR = 2;

/**
 * What stands in for the kit's releases under `--check`, which reads only the
 * repo itself, so the same commit always gives the same result.
 */
const NO_LOOKUP: TagsResult = { error: "--check doesn't look them up" };

/** This package's own version, read from beside `src/` or `dist/`. */
const VERSION: string = (
  JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8")
  ) as { version: string }
).version;

/**
 * Reports what a repo uses from jj-kit, what's outdated or missing, and the
 * next step for each. It changes no file.
 *
 * @param options - The arguments, folder, environment and output.
 * @returns 0 once the report is printed, 1 when `--check` fails, or 2 on an
 *   error.
 */
export function runDoctor(options: RunOptions): number {
  const { argv, cwd, env, readTags = fetchTags, stderr, stdout } = options;
  let values: { check: boolean; json: boolean; private: boolean };

  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        check: { default: false, type: "boolean" },
        json: { default: false, type: "boolean" },
        private: { default: false, type: "boolean" },
      },
    }));
  } catch (error: unknown) {
    stderr(`${COMMAND}: ${messageOf(error)}\n${USAGE}\n`);

    return EXIT_ERROR;
  }

  try {
    const dir = findRoot(cwd);
    const repo = loadRepo(dir);

    if (repo.name === KIT && existsSync(path.join(dir, KIT_SOURCE))) {
      throw new DoctorError(
        "this is jj-kit itself, which runs its pieces from source, so " +
          "there's nothing to report or check"
      );
    }

    const tags = values.check ? NO_LOOKUP : readTags({ env });

    const report = inspect({
      ignores: readIgnores({ env, repo }),
      isPrivate: values.private,
      repo,
      tags,
    });

    const latest =
      "released" in tags
        ? sortVersions(
            tags.released.get("@jjloneman/jj-kit-doctor")?.keys() ?? []
          ).at(-1)
        : undefined;

    for (const problem of report.problems) {
      stderr(`${COMMAND}: ${problem}\n`);
    }

    if (values.json) {
      const output = {
        doctor: { latest: latest ?? null, version: VERSION },
        kit: "jjloneman/jj-kit",
        ...report,
      };

      stdout(`${JSON.stringify(output, undefined, 2)}\n`);
    } else {
      const newer =
        latest !== undefined &&
        compareVersions({ left: VERSION, right: latest }) < 0
          ? ` (${latest} is out, and may know more pieces)`
          : "";

      const text = formatReport({
        isCheck: values.check,
        report,
        title: path.basename(dir),
      });

      stdout(`${COMMAND} ${VERSION}${newer}\n\n${text}`);
    }

    if (values.check && report.failures.length > 0) {
      stderr(`${COMMAND}: the check failed\n`);

      return EXIT_FAILED;
    }

    return EXIT_OK;
  } catch (error: unknown) {
    if (!(error instanceof DoctorError)) {
      throw error;
    }

    stderr(`${COMMAND}: ${error.message}\n`);

    return EXIT_ERROR;
  }
}
