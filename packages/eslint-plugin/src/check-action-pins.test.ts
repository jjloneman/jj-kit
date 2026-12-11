import { execFile } from "node:child_process";
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, test } from "vitest";

/*
 * Checks how `check-action-pins.sh` looks up a pin's tag, and what it says
 * when the lookup fails.
 *
 * - A 404 or a 422 is a tag that isn't there; any other failure is tried
 *   again, then reported as a lookup that failed, not as a missing tag.
 *
 * - The script runs whole, in a scratch git repo per case, with a fake `gh`
 *   that answers each call from the case's list, and a fake `sleep` that
 *   logs how long it was asked to wait, so the backoff costs no time.
 *
 * - It needs the real mikefarah `yq` v4 and bash 4 or later, as
 *   `pinned-uses.agreement.test.ts` does.
 */

/** One answer of the fake `gh`, to one call. */
type Answer = {
  /** Its exit code. */
  code: number;

  /** What it prints on stderr, one line per entry. */
  stderr?: string[];

  /** What it prints on stdout. */
  stdout?: string;
};

/** One way a lookup goes, and what the script should say. */
type Case = {
  /** The fake `gh`'s answers, in order, one per call. */
  answers: Answer[];

  /** The repos the script should look up, in order, one per call. */
  calls: string[];

  /** Names the case, for the test's title. */
  description: string;

  /** Each `::error` line, as `<line>: <message>`. */
  errors: string[];

  /** Whether the workflow pins a second action, `c/d`, after `a/b`. */
  hasSecondPin?: boolean;

  /** Whether `GH_DEBUG` is set, which the fake `gh` then logs for. */
  isDebug?: boolean;

  /** Text the script's stderr must hold, such as a retry line. */
  logs?: string[];

  /** How many seconds the script asks `sleep` for, in order. */
  sleeps: string[];
};

/** The one SHA the workflow pins, which the fake `gh` names as `v1.2.3`'s. */
const SHA = "0123456789abcdef0123456789abcdef01234567";

/** Another SHA, which isn't `v1.2.3`'s. */
const OTHER_SHA = "89abcdef0123456789abcdef0123456789abcdef";

/** The workflow's path in each scratch repo. */
const WORKFLOW_FILE = ".github/workflows/x.yml";

/** The line `a/b`'s pin is on. */
const FIRST_PIN_LINE = 6;

/** The script, from this file's package. */
const SCRIPT = path.join(
  import.meta.dirname,
  "../../../.github/scripts/check-action-pins.sh"
);

/*
 * The fake `gh`, which logs its arguments and answers from `$GH_ANSWERS`.
 *
 * - Each line of that file is one answer, its exit code, stdout and stderr
 *   split by U+001F, which, unlike a tab, `read` never merges.
 *
 * - `printf '%b'` turns each `\n` in an answer into a newline.
 *
 * - It and the fake `sleep` read their stdin to its end, as a real tool
 *   may, so a script that doesn't give them `/dev/null` loses the rows its
 *   loop reads, and a case with two pins fails.
 */
const FAKE_GH = String.raw`#!/usr/bin/env bash
cat > /dev/null
printf '%s\n' "$*" >> "$GH_LOG"
if [[ -n $GH_DEBUG ]]; then
  echo '* Request at 2026-12-10' >&2
fi
call=$(wc -l < "$GH_LOG")
IFS=$'\x1f' read -r code stdout stderr < <(sed -n "$((call))p" "$GH_ANSWERS")
printf '%b' "$stdout"
if [[ -n $stderr ]]; then
  printf '%b\n' "$stderr" >&2
fi
exit "$code"
`;

/** The fake `sleep`, which logs how long it was asked to wait. */
const FAKE_SLEEP = String.raw`#!/usr/bin/env bash
cat > /dev/null
printf '%s\n' "$1" >> "$SLEEP_LOG"
`;

/** The fakes' file mode, octal: written by their owner, run by all. */
const EXECUTABLE_MODE = 0o755;

/** The first major version of bash with `mapfile`, which the script uses. */
const MIN_BASH_MAJOR = 4;

/** The separator between an answer's fields, which `read` never merges. */
const FIELD_SEPARATOR = "\u001F";

/** What the script passes `gh` before each lookup's path. */
const LOOKUP_PREFIX = "api -H Accept: application/vnd.github.sha";

/** The `gh` call that looks up `a/b`'s tag. */
const FIRST_LOOKUP = `${LOOKUP_PREFIX} repos/a/b/commits/v1.2.3`;

/** The `gh` call that looks up `c/d`'s tag. */
const SECOND_LOOKUP = `${LOOKUP_PREFIX} repos/c/d/commits/v1.2.3`;

/** `gh` finding the tag at the pinned SHA. */
const FOUND: Answer = { code: 0, stdout: SHA };

/** `gh` failing with no network, as it prints it. */
const NO_NETWORK: Answer = {
  code: 1,
  stderr: [
    "error connecting to api.github.com",
    "check your internet connection or https://githubstatus.com",
  ],
};

/** `gh` with no token, which exits 4. */
const NO_TOKEN: Answer = {
  code: 4,
  stderr: ["To get started with GitHub CLI, please run:  gh auth login"],
};

/** Runs a command and resolves with its output. */
const EXEC_FILE = promisify(execFile);

/**
 * `gh api` failing with a status, as it prints it.
 *
 * @returns the answer.
 */
function failed({
  message,
  status,
}: {
  /** GitHub's message, or none for a body that isn't JSON. */
  message?: string;

  /** The HTTP status. */
  status: number;
}): Answer {
  if (message === undefined) {
    return {
      code: 1,
      stderr: [`gh: HTTP ${String(status)}`],
      stdout: "<html>Bad gateway</html>",
    };
  }

  return {
    code: 1,
    stderr: [`gh: ${message} (HTTP ${String(status)})`],
    stdout: JSON.stringify({ message, status: String(status) }),
  };
}

/** A 503, as GitHub answered PR #150's lookups. */
const UNAVAILABLE = failed({
  message: "No server is currently available",
  status: 503,
});

/** The cases, each run against a fresh scratch repo. */
const CASES: Case[] = [
  {
    answers: [FOUND],
    calls: [FIRST_LOOKUP],
    description: "the tag at the pinned SHA",
    errors: [],
    sleeps: [],
  },
  {
    answers: [failed({ message: "Server Error", status: 502 }), FOUND],
    calls: [FIRST_LOOKUP, FIRST_LOOKUP],
    description: "a 502, then the tag",
    errors: [],
    logs: [
      "a/b v1.2.3: gh: Server Error (HTTP 502); trying again in 2 seconds.",
    ],
    sleeps: ["2"],
  },
  {
    answers: [NO_NETWORK, FOUND],
    calls: [FIRST_LOOKUP, FIRST_LOOKUP],
    description: "a network error, then the tag",
    errors: [],
    logs: [
      "a/b v1.2.3: error connecting to api.github.com; trying again in 2 " +
        "seconds.",
    ],
    sleeps: ["2"],
  },
  {
    answers: [
      {
        code: 1,
        stderr: ["* Request at 2026-12-10", "gh: Server Error (HTTP 500)"],
      },
      FOUND,
    ],
    calls: [FIRST_LOOKUP, FIRST_LOOKUP],
    description: "a 500 after another stderr line, then the tag",
    errors: [],
    logs: [
      "a/b v1.2.3: gh: Server Error (HTTP 500); trying again in 2 seconds.",
    ],
    sleeps: ["2"],
  },
  {
    answers: [failed({ message: "Not Found", status: 404 })],
    calls: [FIRST_LOOKUP],
    description: "a 404",
    errors: [
      `${String(FIRST_PIN_LINE)}: a/b has no tag v1.2.3 (gh: Not Found ` +
        "(HTTP 404)).",
    ],
    sleeps: [],
  },
  {
    answers: [
      failed({ message: "No commit found for SHA: v1.2.3", status: 422 }),
    ],
    calls: [FIRST_LOOKUP],
    description: "a 422",
    errors: [
      `${String(FIRST_PIN_LINE)}: a/b has no tag v1.2.3 (gh: No commit ` +
        "found for SHA: v1.2.3 (HTTP 422)).",
    ],
    sleeps: [],
  },
  {
    answers: [{ code: 1, stderr: ["gh: Not Found (HTTP 404)\r"] }],
    calls: [FIRST_LOOKUP],
    description: "a 404 with a CRLF ending",
    errors: [
      `${String(FIRST_PIN_LINE)}: a/b has no tag v1.2.3 (gh: Not Found ` +
        "(HTTP 404)).",
    ],
    sleeps: [],
  },
  {
    answers: [NO_NETWORK, NO_NETWORK, NO_NETWORK],
    calls: [FIRST_LOOKUP, FIRST_LOOKUP, FIRST_LOOKUP],
    description: "a network error every time, with `GH_DEBUG` set",
    errors: [
      `${String(FIRST_PIN_LINE)}: couldn't look up a/b v1.2.3 after 3 ` +
        "tries: error connecting to api.github.com.",
    ],
    isDebug: true,
    sleeps: ["2", "4"],
  },
  {
    answers: [failed({ status: 502 }), failed({ status: 404 })],
    calls: [FIRST_LOOKUP, FIRST_LOOKUP],
    description: "a 502 with no message, then a 404 with none",
    errors: [
      `${String(FIRST_PIN_LINE)}: a/b has no tag v1.2.3 (gh: HTTP 404).`,
    ],
    logs: ["a/b v1.2.3: gh: HTTP 502; trying again in 2 seconds."],
    sleeps: ["2"],
  },
  {
    answers: [UNAVAILABLE, UNAVAILABLE, UNAVAILABLE],
    calls: [FIRST_LOOKUP, FIRST_LOOKUP, FIRST_LOOKUP],
    description: "a 503 every time",
    errors: [
      `${String(FIRST_PIN_LINE)}: couldn't look up a/b v1.2.3 after 3 ` +
        "tries: gh: No server is currently available (HTTP 503).",
    ],
    logs: ["trying again in 2 seconds.", "trying again in 4 seconds."],
    sleeps: ["2", "4"],
  },
  {
    answers: [
      failed({ message: "Upstream said HTTP 404", status: 502 }),
      FOUND,
    ],
    calls: [FIRST_LOOKUP, FIRST_LOOKUP],
    description: "a 502 whose message names a 404, then the tag",
    errors: [],
    sleeps: ["2"],
  },
  {
    answers: [NO_TOKEN],
    calls: [FIRST_LOOKUP],
    description: "no token, which a retry can't fix",
    errors: [
      `${String(FIRST_PIN_LINE)}: couldn't look up a/b v1.2.3 after 1 ` +
        "try: To get started with GitHub CLI, please run:  gh auth login.",
    ],
    sleeps: [],
  },
  {
    answers: [{ code: 1 }, { code: 1 }, { code: 1 }],
    calls: [FIRST_LOOKUP, FIRST_LOOKUP, FIRST_LOOKUP],
    description: "a failure with no output",
    errors: [
      `${String(FIRST_PIN_LINE)}: couldn't look up a/b v1.2.3 after 3 ` +
        "tries: gh exited 1.",
    ],
    sleeps: ["2", "4"],
  },
  {
    answers: [
      failed({ message: "100% busy", status: 503 }),
      failed({ message: "100% busy", status: 503 }),
      failed({ message: "100% busy", status: 503 }),
    ],
    calls: [FIRST_LOOKUP, FIRST_LOOKUP, FIRST_LOOKUP],
    description: "a `%` in the error, which a workflow command escapes",
    errors: [
      `${String(FIRST_PIN_LINE)}: couldn't look up a/b v1.2.3 after 3 ` +
        "tries: gh: 100%25 busy (HTTP 503).",
    ],
    sleeps: ["2", "4"],
  },
  {
    answers: [
      failed({ message: "Server Error", status: 502 }),
      { code: 0, stdout: OTHER_SHA },
    ],
    calls: [FIRST_LOOKUP, FIRST_LOOKUP],
    description: "a 502, then the tag at another SHA",
    errors: [
      `${String(FIRST_PIN_LINE)}: a/b v1.2.3 is ${OTHER_SHA}, not ${SHA}.`,
    ],
    sleeps: ["2"],
  },
  {
    answers: [UNAVAILABLE, UNAVAILABLE, UNAVAILABLE, FOUND],
    calls: [FIRST_LOOKUP, FIRST_LOOKUP, FIRST_LOOKUP, SECOND_LOOKUP],
    description: "two pins, the first failing every time",
    errors: [
      `${String(FIRST_PIN_LINE)}: couldn't look up a/b v1.2.3 after 3 ` +
        "tries: gh: No server is currently available (HTTP 503).",
    ],
    hasSecondPin: true,
    sleeps: ["2", "4"],
  },
];

/** The scratch folder holding the fakes and each case's folder. */
let scratch = "";

/** The environment the script and `git` run in. */
let scriptEnv: NodeJS.ProcessEnv = {};

/**
 * Runs the script over a scratch repo holding a case's workflow, with the
 * fake `gh` answering from the case's list.
 *
 * @returns what the script says, and what it ran.
 */
async function check({
  answers,
  hasSecondPin,
  isDebug,
}: {
  /** The fake `gh`'s answers, in order. */
  answers: Answer[];

  /** Whether the workflow pins `c/d` too. */
  hasSecondPin: boolean;

  /** Whether the script runs with `GH_DEBUG` set. */
  isDebug: boolean;
}): Promise<{
  /** Each `gh` call's arguments, in order. */
  calls: string[];

  /** The script's exit code. */
  code: number;

  /** The files the script left in its `TMPDIR`. */
  leftovers: string[];

  /** Each `sleep` call's argument, in order. */
  sleeps: string[];

  /** What it prints on stderr, its `::error` lines included. */
  stderr: string;
}> {
  const folder = await mkdtemp(path.join(scratch, "case-"));
  const repo = path.join(folder, "repo");
  const temp = path.join(folder, "tmp");
  const ghLog = path.join(folder, "gh.log");
  const sleepLog = path.join(folder, "sleep.log");
  const ghAnswers = path.join(folder, "gh.answers");

  const env = {
    ...scriptEnv,
    GH_ANSWERS: ghAnswers,
    GH_DEBUG: isDebug ? "api" : "",
    GH_LOG: ghLog,
    SLEEP_LOG: sleepLog,
    TMPDIR: temp,
  };

  await mkdir(path.join(repo, ".github/workflows"), { recursive: true });
  await mkdir(temp);
  await writeFile(path.join(repo, WORKFLOW_FILE), workflow(hasSecondPin));
  await writeFile(ghLog, "");
  await writeFile(sleepLog, "");

  await writeFile(
    ghAnswers,
    answers
      .map(({ code, stderr = [], stdout = "" }) =>
        [String(code), stdout, stderr.join(String.raw`\n`)].join(
          FIELD_SEPARATOR
        )
      )
      .join("\n") + "\n"
  );

  await EXEC_FILE("git", ["init", "--quiet"], { cwd: repo, env });
  await EXEC_FILE("git", ["add", "--", WORKFLOW_FILE], { cwd: repo, env });

  const { code, stderr } = await EXEC_FILE(SCRIPT, [], { cwd: repo, env }).then(
    (result) => ({ code: 0, stderr: result.stderr }),
    (error: unknown) => {
      if (
        error instanceof Error &&
        "code" in error &&
        "stderr" in error &&
        typeof error.code === "number" &&
        typeof error.stderr === "string"
      ) {
        return { code: error.code, stderr: error.stderr };
      }

      throw error;
    }
  );

  /**
   * Reads a log the fakes wrote, one entry per line.
   *
   * @param log - the log's path.
   * @returns its lines.
   */
  async function lines(log: string): Promise<string[]> {
    return (await readFile(log, "utf8")).split("\n").filter(Boolean);
  }

  return {
    calls: await lines(ghLog),
    code,
    leftovers: await readdir(temp),
    sleeps: await lines(sleepLog),
    stderr,
  };
}

/**
 * Writes a workflow pinning `a/b`, and `c/d` after it when asked.
 *
 * @param hasSecondPin - whether to pin `c/d` too.
 * @returns the workflow's text.
 */
function workflow(hasSecondPin: boolean): string {
  const steps = [`      - uses: a/b@${SHA} # v1.2.3`];

  if (hasSecondPin) {
    steps.push(`      - uses: c/d@${SHA} # v1.2.3`);
  }

  return [
    "on: push",
    "jobs:",
    "  x:",
    "    runs-on: ubuntu-latest",
    "    steps:",
    ...steps,
    "",
  ].join("\n");
}

describe("check-action-pins.sh's tag lookup", () => {
  beforeAll(async () => {
    scratch = await mkdtemp(path.join(tmpdir(), "jj-kit-pin-lookup-"));

    const bin = path.join(scratch, "bin");

    await mkdir(bin);
    await writeFile(path.join(bin, "gh"), FAKE_GH, { mode: EXECUTABLE_MODE });

    await writeFile(path.join(bin, "sleep"), FAKE_SLEEP, {
      mode: EXECUTABLE_MODE,
    });

    // A hook's `GIT_DIR` or `GIT_INDEX_FILE` would point the scratch repo's
    // `git` at jj-kit's own, so none reaches it.
    scriptEnv = Object.fromEntries(
      Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_"))
    );

    scriptEnv.PATH = `${bin}${path.delimiter}${process.env.PATH ?? ""}`;

    const yq = await EXEC_FILE("yq", ["--version"], { env: scriptEnv }).catch(
      () => ({ stdout: "" })
    );

    const bash = await EXEC_FILE("bash", ["-c", "echo ${BASH_VERSINFO[0]}"], {
      env: scriptEnv,
    }).catch(() => ({ stdout: "0" }));

    if (!/mikefarah\/yq.* v4\./u.test(yq.stdout)) {
      throw new Error(
        "check-action-pins.sh needs mikefarah's yq v4 on PATH, not " +
          `"${yq.stdout.trim()}".`
      );
    }

    if (Number(bash.stdout) < MIN_BASH_MAJOR) {
      throw new Error(
        `check-action-pins.sh needs bash ${String(MIN_BASH_MAJOR)} or later ` +
          "on PATH, such as Homebrew's."
      );
    }
  });

  afterAll(async () => {
    await rm(scratch, { force: true, recursive: true });
  });

  // Each case waits on its own processes, so they run side by side; a
  // concurrent test asserts through its own `expect`.
  test.concurrent.for(CASES)(
    "$description",
    async (
      {
        answers,
        calls,
        errors,
        hasSecondPin = false,
        isDebug = false,
        logs = [],
        sleeps,
      },
      { expect }
    ) => {
      // Given - a pinned workflow, and how each `gh` call answers

      // When - the script checks it
      const result = await check({ answers, hasSecondPin, isDebug });

      // Then - it fails only on an error, says what each case names, asks
      // for only the calls and waits it names, and leaves no temp file
      const errorLines = [
        ...result.stderr.matchAll(
          /^::error file=[^,]*,line=(?<line>\d+)::(?<message>.*)$/gmu
        ),
      ].map(({ groups }) => `${groups?.line ?? ""}: ${groups?.message ?? ""}`);

      const otherLines = result.stderr
        .split("\n")
        .filter((line) => line !== "" && !line.startsWith("::error "));

      expect(errorLines).toStrictEqual(errors);
      expect(result.code).toBe(errors.length > 0 ? 1 : 0);
      expect(result.calls).toStrictEqual(calls);
      expect(result.sleeps).toStrictEqual(sleeps);
      expect(result.leftovers).toStrictEqual([]);

      for (const log of logs) {
        expect(result.stderr).toContain(log);
      }

      expect(otherLines.filter((line) => line.startsWith("::"))).toStrictEqual(
        []
      );
    }
  );
});
