import { type RunCommand, runOrThrow } from "./command.ts";
import { CreateError } from "./errors.ts";
import { OWNER } from "./files/repo.ts";

/** What GitHub's API gives for something that's there. */
export type Found = Record<string, unknown>;

/** The repo whose API is called. */
export type GithubRepo = {
  /** Its folder here. */
  dir: string;

  /** Its name on GitHub. */
  repoName: string;

  /** Runs commands. */
  run: RunCommand;
};

/**
 * Reads something from the repo's API.
 *
 * @returns What it holds, or nothing when it isn't there.
 * @throws {@link CreateError} On any other answer, such as a lost network.
 */
export function readGithub({
  path: route,
  repo: { dir, repoName, run },
}: {
  /** Its path after the repo's own, empty for the repo itself. */
  path: string;

  /** The repo. */
  repo: GithubRepo;
}): Found | undefined {
  const url = toRoute({ path: route, repoName });
  const result = run({ args: ["api", url], command: "gh", cwd: dir });

  if (result.status === 0) {
    return JSON.parse(result.stdout) as Found;
  }

  // An empty repo answers 409 for its commits, and an unknown commit 422.
  if (/\(HTTP (?:404|409|422)\)/u.test(result.stderr)) {
    return undefined;
  }

  throw new CreateError(`GitHub didn't answer:\n${result.stderr.trim()}`);
}

/**
 * Writes something through the repo's API.
 *
 * @throws {@link CreateError} When GitHub refuses it.
 */
export function writeGithub({
  body,
  method,
  path: route,
  repo: { dir, repoName, run },
}: {
  /** What to write. */
  body: object;

  /** The HTTP method. */
  method: "PATCH" | "POST" | "PUT";

  /** Its path after the repo's own, empty for the repo itself. */
  path: string;

  /** The repo. */
  repo: GithubRepo;
}): void {
  runOrThrow({
    args: [
      "api",
      "--method",
      method,
      toRoute({ path: route, repoName }),
      "--input",
      "-",
      "--silent",
    ],
    command: "gh",
    cwd: dir,
    input: JSON.stringify(body),
    run,
  });
}

/**
 * Names something in the repo's API.
 *
 * @returns Its route.
 */
function toRoute({
  path: route,
  repoName,
}: {
  /** Its path after the repo's own, empty for the repo itself. */
  path: string;

  /** The repo's name. */
  repoName: string;
}): string {
  return `repos/${OWNER}/${repoName}${route === "" ? "" : `/${route}`}`;
}
