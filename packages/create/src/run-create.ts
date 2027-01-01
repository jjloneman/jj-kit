import type { TagsResult } from "@jjloneman/jj-kit-doctor";

import { type Answers, type Ask, completeAnswers } from "./answers.ts";
import { checkName, type Command, dropScope, readArgs, USAGE } from "./args.ts";
import { type RunCommand, runOrThrow } from "./command.ts";
import { CreateError, isSystemError, UsageError } from "./errors.ts";
import { buildFiles } from "./files/build-files.ts";
import { OWNER } from "./files/repo.ts";
import {
  hasCommittedLockfile,
  inspectFolder,
  type SavedRun,
  writeRepo,
} from "./folder.ts";
import { checkSignIn, setUpGithub } from "./github.ts";
import { pickVersions } from "./kit-versions.ts";

/** What the command reads, runs and prints to. */
export type CreateOptions = {
  /** The arguments after the command's name. */
  argv: string[];

  /** Asks a question, or nothing when there's no terminal to ask in. */
  ask: Ask | undefined;

  /** The folder it runs in. */
  cwd: string;

  /** Reads the kit's releases. */
  readTags: () => TagsResult;

  /** Runs commands. */
  run: RunCommand;

  /** Prints to standard error. */
  stderr: (text: string) => void;

  /** Prints to standard output. */
  stdout: (text: string) => void;

  /** The year a license starts from. */
  year: number;
};

/** The exit code when the repo is ready. */
const EXIT_OK = 0;

/** The exit code when something failed, which running it again may get past. */
const EXIT_FAILED = 1;

/** The exit code for a wrong argument. */
const EXIT_USAGE = 2;

/** The name each message opens with. */
const COMMAND = "create-jj-kit";

/**
 * Starts a new repo with the whole kit in place, or picks up one an earlier run
 * left unfinished.
 *
 * @param options - The arguments, the folder, and how to run, ask and print.
 * @returns 0 when the repo is ready, 1 when something failed, or 2 for a wrong
 *   argument.
 */
export async function runCreate(options: CreateOptions): Promise<number> {
  const { argv, cwd, stderr, stdout } = options;

  try {
    const command = readArgs({ argv, cwd });

    if (command === undefined) {
      stdout(USAGE);

      return EXIT_OK;
    }

    await start({ command, options });

    return EXIT_OK;
  } catch (error: unknown) {
    if (error instanceof UsageError) {
      stderr(`${COMMAND}: ${error.message}\n\n${USAGE}`);

      return EXIT_USAGE;
    }

    if (error instanceof CreateError || isSystemError(error)) {
      stderr(`${COMMAND}: ${error.message}\n`);

      return EXIT_FAILED;
    }

    throw error;
  }
}

/**
 * Checks that the name and the flags agree with what an earlier run was told.
 *
 * @throws {@link UsageError} When they don't.
 */
function checkSame({
  command: { dir, given, isHere, packageName },
  saved,
}: {
  /** What the command was asked to do. */
  command: Command;

  /** What the earlier run was. */
  saved: SavedRun;
}): void {
  const held = `${dir} holds ${describe(saved)}, started earlier`;

  // Not "name it that": a folder renamed since would leave that name free, so
  // the run would start a second repo.
  if (!isHere && packageName !== saved.packageName) {
    throw new UsageError(
      `${held}; to go on with it, run this in that folder with . for the ` +
        "name, or pick another folder"
    );
  }

  const isSame = Object.entries(given).every(
    ([name, isYes]) => saved.answers[name as keyof Answers] === isYes
  );

  if (!isSame) {
    throw new UsageError(
      `${held}; leave those flags out to go on with it, or pick another folder`
    );
  }
}

/**
 * Names the kind of repo an earlier run started.
 *
 * @param saved - The earlier run.
 * @returns Its name and its flags.
 */
function describe({
  answers: { hasCode, isPublic, isPublished },
  packageName,
}: SavedRun): string {
  return [
    packageName,
    isPublic ? "--public" : "--private",
    hasCode ? "--code" : "--no-code",
    isPublished ? "--npm" : "--no-npm",
  ].join(" ");
}

/**
 * Lists what's left for the owner to do by hand.
 *
 * @returns One line each, or none.
 */
function listLeft({
  answers: { isPublished },
  command: { shouldInstall, shouldSetUpGithub },
  packageName,
  repoName,
}: {
  /** What kind of repo it is. */
  answers: Answers;

  /** What the command was asked to do. */
  command: Command;

  /** The repo's npm name. */
  packageName: string;

  /** The repo's name. */
  repoName: string;
}): string[] {
  return [
    ...(shouldInstall
      ? []
      : [
          "run pnpm install, then pnpm check, which writes the lockfile, the " +
            "shared rules in AGENTS.md and the README's badges",
        ]),
    "say what the repo is for, in README.md, AGENTS.md and package.json",
    ...(shouldSetUpGithub
      ? []
      : [
          "run this command again with --github to commit it, push it and set " +
            `up ${OWNER}/${repoName}`,
        ]),
    ...(isPublished
      ? [
          `publish a first version of ${packageName} by hand, then add ` +
            "release.yml as its trusted publisher on npm, before merging the " +
            "first version PR",
        ]
      : []),
  ];
}

/**
 * Starts the repo, or goes on with it.
 *
 * - Everything that can refuse the run does so before anything is written.
 *
 * - The install and the check are skipped once the last commit holds the
 *   lockfile, since by then the install has run and the repo is its owner's to
 *   change.
 *
 * - The repo's name comes from the earlier run, not from its folder, which may
 *   have been renamed since.
 *
 * @throws {@link CreateError} At the first thing that fails.
 */
async function start({
  command,
  options: { ask, cwd, readTags, run, stdout, year },
}: {
  /** What the command was asked to do. */
  command: Command;

  /** How to run, ask and print. */
  options: CreateOptions;
}): Promise<void> {
  const { dir, given } = command;
  const saved = inspectFolder({ dir, run });
  const packageName = saved?.packageName ?? command.packageName;
  const repoName = dropScope(packageName);

  if (saved === undefined) {
    checkName(packageName);
  } else {
    checkSame({ command, saved });
  }

  if (command.shouldSetUpGithub) {
    checkSignIn({ cwd, run });
  }

  const answers = saved?.answers ?? (await completeAnswers({ ask, given }));

  let files = saved?.files ?? [];

  if (saved?.isWritten === true) {
    stdout(`Going on with ${dir}, whose files are already written.\n`);
  } else {
    const tags = readTags();

    if ("error" in tags) {
      throw new CreateError(`${tags.error}; nothing was written`);
    }

    const built = buildFiles({
      answers,
      kit: pickVersions({ answers, released: tags.released }),
      packageName,
      repoName,
      year,
    });

    writeRepo({ answers, dir, files: built, packageName, run });
    files = built.map((file) => file.path);
    stdout(`Wrote ${String(files.length)} files to ${dir}.\n`);
  }

  try {
    if (command.shouldInstall && !hasCommittedLockfile({ dir, run })) {
      for (const script of ["install", "check"]) {
        stdout(`\npnpm ${script}\n`);

        runOrThrow({
          args: [script],
          command: "pnpm",
          cwd: dir,
          isShown: true,
          run,
        });
      }
    }

    if (command.shouldSetUpGithub) {
      stdout("\n");

      setUpGithub({
        dir,
        files,
        isPublic: answers.isPublic,
        repoName,
        report: (line) => {
          stdout(`${line}\n`);
        },
        run,
      });
    }
  } catch (error: unknown) {
    if (error instanceof CreateError) {
      throw new CreateError(
        `${error.message}\n\nNothing was undone. Once that's fixed, run the ` +
          "same command again: it picks up where this stopped."
      );
    }

    throw error;
  }

  const left = listLeft({ answers, command, packageName, repoName }).map(
    (line) => `- ${line}\n`
  );

  stdout(`\n${repoName} is ready. Left for you:\n${left.join("")}`);
}
