import path from "node:path";
import { parseArgs } from "node:util";

import type { Answers } from "./answers.ts";

import { messageOf, UsageError } from "./errors.ts";

/** What the command was asked to do. */
export type Command = {
  /** The folder to make the repo in, as an absolute path. */
  dir: string;

  /** The answers the flags gave. */
  given: Partial<Answers>;

  /** Whether it was given `.`, which names no scope a package may have. */
  isHere: boolean;

  /**
   * The npm name, with its scope if it was given one. This folder's name is
   * unchecked, so `checkName` it before starting a new repo.
   */
  packageName: string;

  /** Whether to install the dependencies and run the check. */
  shouldInstall: boolean;

  /** Whether to set the repo up on GitHub. */
  shouldSetUpGithub: boolean;
};

/** How to run the command. */
export const USAGE = `usage: pnpm create @jjloneman/jj-kit <name> [options]

  <name>              the repo's name and its new folder, or . for this folder;
                      a package may have a scope, as @jjloneman/<name>

  --public|--private  whether anyone can read it on GitHub
  --code|--no-code    whether it holds code
  --npm|--no-npm      whether it's published to npm
  --github            also commit, push and set up the repo on GitHub
  --no-install        only write the files; can't be given with --github
  --help              print this

It asks for whatever isn't given. If it fails partway, run it again: it picks
up where it stopped.
`;

/** The longest name GitHub gives a repo, in characters. */
const NAME_MAX = 100;

/** A repo's name, which npm takes too: lowercase, opening with no symbol. */
const REPO_NAME = /^[a-z\d][\w.-]*$/u;

/** An npm scope and the name after it. */
const SCOPED_NAME = /^(?<scope>@[a-z\d][\w.-]*)\/(?<name>[^/]+)$/u;

/** Names that npm or GitHub refuses, or that mean something else. */
const REFUSED_NAMES = ["favicon.ico", "node_modules"];

/**
 * Checks that a name will do for both the GitHub repo and the npm package.
 *
 * @param packageName - The npm name.
 * @throws {@link UsageError} When npm or GitHub would refuse it.
 */
export function checkName(packageName: string): void {
  const repoName = dropScope(packageName);

  if (
    !REPO_NAME.test(repoName) ||
    packageName !== packageName.toLowerCase() ||
    repoName.length > NAME_MAX ||
    repoName.endsWith(".git") ||
    REFUSED_NAMES.includes(repoName)
  ) {
    throw new UsageError(
      `${JSON.stringify(packageName)} can't name both a GitHub repo and an ` +
        "npm package: use lowercase letters, digits, dots, dashes and " +
        "underscores, opening with a letter or a digit"
    );
  }
}

/**
 * Takes the scope off an npm name, which leaves the repo's.
 *
 * @param packageName - The npm name.
 * @returns The repo's name.
 */
export function dropScope(packageName: string): string {
  return SCOPED_NAME.exec(packageName)?.groups?.name ?? packageName;
}

/**
 * Reads the command's arguments.
 *
 * @returns What to do, or `undefined` to print the usage.
 * @throws {@link UsageError} On an unknown flag, two flags that contradict each
 *   other, or a name npm or GitHub would refuse.
 */
export function readArgs({
  argv,
  cwd,
}: {
  /** The arguments after the command's name. */
  argv: string[];

  /** The folder the command runs in. */
  cwd: string;
}): Command | undefined {
  const { positionals, values } = parse(argv);

  if (values.help === true) {
    return undefined;
  }

  const [target, ...extra] = positionals;

  if (target === undefined || extra.length > 0) {
    throw new UsageError("give one name for the repo");
  }

  if (values.github === true && values["no-install"] === true) {
    throw new UsageError(
      "--github needs the install, whose git hooks check the first commit"
    );
  }

  return {
    ...readName({ cwd, target }),
    given: {
      ...choose({ name: "isPublic", no: "private", values, yes: "public" }),
      ...choose({ name: "hasCode", no: "no-code", values, yes: "code" }),
      ...choose({ name: "isPublished", no: "no-npm", values, yes: "npm" }),
    },
    shouldInstall: values["no-install"] !== true,
    shouldSetUpGithub: values.github === true,
  };
}

/**
 * Reads one answer from its two flags.
 *
 * @returns The answer by its name, or nothing when neither flag was given.
 * @throws {@link UsageError} When both were.
 */
function choose({
  name,
  no,
  values,
  yes,
}: {
  /** The answer's name. */
  name: keyof Answers;

  /** The flag that means no. */
  no: string;

  /** The flags given. */
  values: Record<string, boolean | undefined>;

  /** The flag that means yes. */
  yes: string;
}): Partial<Answers> {
  if (values[yes] === true && values[no] === true) {
    throw new UsageError(`--${yes} and --${no} contradict each other`);
  }

  if (values[yes] === true || values[no] === true) {
    return { [name]: values[yes] === true };
  }

  return {};
}

/**
 * Splits the arguments into flags and names.
 *
 * @param argv - The arguments.
 * @returns Both.
 * @throws {@link UsageError} On an unknown flag.
 */
function parse(argv: string[]): {
  /** Everything that isn't a flag. */
  positionals: string[];

  /** The flags given. */
  values: Record<string, boolean | undefined>;
} {
  try {
    return parseArgs({
      allowPositionals: true,
      args: argv,
      options: {
        code: { type: "boolean" },
        github: { type: "boolean" },
        help: { short: "h", type: "boolean" },
        "no-code": { type: "boolean" },
        "no-install": { type: "boolean" },
        "no-npm": { type: "boolean" },
        npm: { type: "boolean" },
        private: { type: "boolean" },
        public: { type: "boolean" },
      },
    });
  } catch (error: unknown) {
    throw new UsageError(messageOf(error));
  }
}

/**
 * Reads the repo's npm name and its folder.
 *
 * - This folder's own name isn't checked here, since a repo started earlier
 *   keeps the name it was given, whatever its folder is called now.
 *
 * @returns Both, and whether the folder is this one.
 * @throws {@link UsageError} On a name npm or GitHub would refuse.
 */
function readName({
  cwd,
  target,
}: {
  /** The folder the command runs in. */
  cwd: string;

  /** The name as given, or `.`. */
  target: string;
}): Pick<Command, "dir" | "isHere" | "packageName"> {
  if (target === ".") {
    return { dir: cwd, isHere: true, packageName: path.basename(cwd) };
  }

  checkName(target);

  return {
    dir: path.join(cwd, dropScope(target)),
    isHere: false,
    packageName: target,
  };
}
