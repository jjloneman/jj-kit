import { spawnSync } from "node:child_process";
import path from "node:path";

/** Every released version of each piece, with the commit its tag names. */
export type ReleasedVersions = ReadonlyMap<string, ReadonlyMap<string, string>>;

/** The kit's tags, or why they can't be read. */
export type TagsResult = { error: string } | { released: ReleasedVersions };

/** The kit's repository, whose `<name>@<version>` tags name each release. */
const KIT_URL = "https://github.com/jjloneman/jj-kit";

/** How long git may take, in milliseconds: 10 seconds. */
const TIMEOUT_MS = 10_000;

/** How many milliseconds a second has, to name the timeout in seconds. */
const MS_PER_SECOND = 1000;

/**
 * One line of `git ls-remote --tags`: a commit, then `<name>@<x.y.z>`.
 *
 * - An annotated tag also gets a `^{}` line, right after its own, with the
 *   commit it points at.
 */
const TAG_LINE = new RegExp(
  [
    String.raw`^(?<sha>[0-9a-f]{40})\trefs/tags/`,
    String.raw`(?<name>\S+)@(?<version>\d+\.\d+\.\d+)(?:\^\{\})?$`,
  ].join(""),
  "u"
);

/**
 * Lists the kit's released versions from its git tags.
 *
 * - Git runs outside the repo and the home folder, with its config files, its
 *   variables and its prompts off, so a URL rewrite, a saved login or a CI
 *   job's token never reaches the call, and it never waits for an answer.
 *
 * @returns The versions, or why they can't be read.
 */
export function fetchTags({
  env,
  timeoutMs = TIMEOUT_MS,
}: {
  /** The command's environment, whose `PATH` finds git. */
  env: NodeJS.ProcessEnv;

  /** How long git may take, in milliseconds. */
  timeoutMs?: number;
}): TagsResult {
  const inherited = Object.fromEntries(
    Object.entries(env).filter(([name]) => !name.startsWith("GIT_"))
  );

  const result = spawnSync("git", ["ls-remote", "--tags", KIT_URL], {
    cwd: path.parse(process.cwd()).root,
    encoding: "utf8",
    env: {
      ...inherited,

      // Empty, it also keeps git from falling back to `SSH_ASKPASS`.
      GIT_ASKPASS: "",
      GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_TERMINAL_PROMPT: "0",

      // Git's HTTP client reads logins from `~/.netrc`.
      HOME: "/dev/null",
    },
    killSignal: "SIGKILL",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: timeoutMs,
  });

  if (result.error !== undefined) {
    if ("code" in result.error && result.error.code === "ETIMEDOUT") {
      const seconds = String(timeoutMs / MS_PER_SECOND);

      return { error: `git didn't answer within ${seconds} seconds` };
    }

    return { error: `git didn't run (${result.error.message})` };
  }

  if (result.status !== 0) {
    const [reason = ""] = result.stderr.trim().split("\n");

    return { error: `git couldn't list jj-kit's tags (${reason})` };
  }

  const released = parseTags(result.stdout);

  return released.size === 0
    ? { error: "jj-kit's tags name no release" }
    : { released };
}

/**
 * Reads the output of `git ls-remote --tags`.
 *
 * @param text - The output.
 * @returns Each piece's versions and their commits.
 */
export function parseTags(text: string): ReleasedVersions {
  const released = new Map<string, Map<string, string>>();

  for (const line of text.split("\n")) {
    const groups = TAG_LINE.exec(line)?.groups;

    if (groups !== undefined) {
      const { name = "", sha = "", version = "" } = groups;
      const versions = released.get(name) ?? new Map<string, string>();

      released.set(name, versions.set(version, sha));
    }
  }

  return released;
}
