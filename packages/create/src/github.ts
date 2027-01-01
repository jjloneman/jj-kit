import { readFileSync } from "node:fs";
import path from "node:path";

import { type RunCommand, runOrThrow } from "./command.ts";
import { CreateError } from "./errors.ts";
import { OWNER } from "./files/repo.ts";
import { RULESET_NAME, RULESET_PATH } from "./files/ruleset.ts";
import { hasCommit, hasCommittedLockfile, LOCKFILE } from "./folder.ts";
import {
  type Found,
  type GithubRepo,
  readGithub,
  writeGithub,
} from "./github-api.ts";
import { LABELS } from "./labels.ts";

/** What the steps need to know. */
export type GithubSetup = {
  /** Each file the command wrote, by its path from the root. */
  files: string[];

  /** Whether anyone can read the repo on GitHub. */
  isPublic: boolean;

  /** Prints one line on what a step did. */
  report: (line: string) => void;
} & GithubRepo;

/** One thing to set up, which looks at what's there before it acts. */
type Step = {
  /**
   * Says whether it's done, by looking at the repo or at GitHub rather than at
   * any record of an earlier run.
   */
  isDone: () => boolean;

  /** What it sets up, as the report names it. */
  name: string;

  /** Does it. */
  run: () => void;
};

/**
 * How pull requests merge: squashed, under the title `🏷️ PR title` checks, the
 * branch deleted after, as jj-kit's own repo is set.
 */
const MERGE_SETTINGS = {
  allow_merge_commit: false,
  allow_rebase_merge: false,
  allow_squash_merge: true,
  delete_branch_on_merge: true,
  has_wiki: false,
  squash_merge_commit_message: "COMMIT_MESSAGES",
  squash_merge_commit_title: "PR_TITLE",
};

/**
 * What the workflows' token may do: only read unless a job asks for more, and
 * open the version PR, which GitHub turns off by default.
 */
const WORKFLOW_SETTINGS = {
  can_approve_pull_request_reviews: true,
  default_workflow_permissions: "read",
};

/** How many labels GitHub lists at once, its most. */
const LABELS_PAGE = 100;

/**
 * Checks that `gh` is installed and signed in as the owner, before anything is
 * written.
 *
 * @throws {@link CreateError} When it isn't.
 */
export function checkSignIn({
  cwd,
  run,
}: {
  /** The folder to run in. */
  cwd: string;

  /** Runs commands. */
  run: RunCommand;
}): void {
  const login = runOrThrow({
    args: ["api", "user", "--jq", ".login"],
    command: "gh",
    cwd,
    run,
  });

  if (login !== OWNER) {
    throw new CreateError(
      `gh is signed in as ${login}, and the kit sets up ${OWNER}'s repos; ` +
        "switch with gh auth switch"
    );
  }
}

/**
 * Commits the repo, puts it on GitHub and sets it up there.
 *
 * - Each step is skipped when what it makes is already there, so running this
 *   again after a failure does only what's left.
 *
 * - The ruleset comes last, since it refuses a push to `main`, the first one
 *   included.
 *
 * @param setup - The repo, and how to run commands and report.
 * @throws {@link CreateError} At the first step that fails, named.
 */
export function setUpGithub(setup: GithubSetup): void {
  const steps = [
    commitStep(setup),
    repoStep(setup),
    remoteStep(setup),
    pushStep(setup),
    mergeStep(setup),
    workflowStep(setup),
    labelStep(setup),
    ...(setup.isPublic ? [rulesetStep(setup)] : []),
  ];

  for (const { isDone, name, run } of steps) {
    try {
      if (isDone()) {
        setup.report(`✓ ${name}: already there`);
      } else {
        run();
        setup.report(`✓ ${name}`);
      }
    } catch (error: unknown) {
      if (error instanceof CreateError) {
        throw new CreateError(`✗ ${name}: ${error.message}`);
      }

      throw error;
    }
  }
}

/**
 * Describes the first commit.
 *
 * @param setup - The repo.
 * @returns The step.
 */
function commitStep({ dir, files, repoName, run }: GithubSetup): Step {
  return {
    isDone: () => {
      if (!hasCommit({ dir, run })) {
        return false;
      }

      if (!hasCommittedLockfile({ dir, run })) {
        throw new CreateError(
          `the repo's last commit holds no ${LOCKFILE}, which CI installs ` +
            "from; commit it, with whatever else the install and the check " +
            "changed"
        );
      }

      return true;
    },
    name: "first commit",
    run: () => {
      const known = [...files, LOCKFILE];

      const unknown = runGit({
        args: ["ls-files", "--cached", "--exclude-standard", "--others", "-z"],
        dir,
        run,
      })
        .split("\0")
        .filter((file) => file !== "" && !known.includes(file));

      if (unknown.length > 0) {
        throw new CreateError(
          `this command didn't write ${unknown.join(", ")}, so it won't ` +
            "publish it; commit by hand, or move it away for now"
        );
      }

      runGit({ args: ["add", "--all"], dir, run });

      runGit({
        args: [
          "commit",
          "--message",
          `feat(repo): ✨ start ${repoName} from jj-kit`,
        ],
        dir,
        run,
      });
    },
  };
}

/**
 * Says whether GitHub's answer holds each setting.
 *
 * @returns Whether it does.
 */
function hasSettings({
  found,
  settings,
}: {
  /** GitHub's answer. */
  found: Found | undefined;

  /** The settings. */
  settings: Record<string, unknown>;
}): boolean {
  return Object.entries(settings).every(
    ([name, value]) => found?.[name] === value
  );
}

/**
 * Says whether GitHub's repo holds the first commit.
 *
 * @param setup - The repo.
 * @returns Whether it does.
 */
function holdsFirstCommit(setup: GithubSetup): boolean {
  const { dir, run } = setup;

  const [first = ""] = runGit({
    args: ["rev-list", "--max-parents=0", "HEAD"],
    dir,
    run,
  }).split("\n");

  return readGithub({ path: `commits/${first}`, repo: setup }) !== undefined;
}

/**
 * Describes the labels.
 *
 * - One of GitHub's own is renamed rather than deleted, since only a deletion
 *   can lose something.
 *
 * @param setup - The repo.
 * @returns The step.
 */
function labelStep(setup: GithubSetup): Step {
  /**
   * Lists the repo's labels.
   *
   * @returns Their names.
   */
  function listLabels(): Set<string> {
    const labels = readGithub({
      path: `labels?per_page=${String(LABELS_PAGE)}`,
      repo: setup,
    }) as { name: string }[] | undefined;

    return new Set(labels?.map(({ name }) => name));
  }

  return {
    isDone: () => {
      const names = listLabels();

      return LABELS.every(({ name }) => names.has(name));
    },
    name: "labels",
    run: () => {
      const names = listLabels();

      for (const { color, description, name, replaces } of LABELS) {
        if (names.has(name)) {
          continue;
        }

        if (replaces !== undefined && names.has(replaces)) {
          writeGithub({
            body: { color, description, new_name: name },
            method: "PATCH",
            path: `labels/${replaces}`,
            repo: setup,
          });
        } else {
          writeGithub({
            body: { color, description, name },
            method: "POST",
            path: "labels",
            repo: setup,
          });
        }
      }
    },
  };
}

/**
 * Describes how pull requests merge.
 *
 * @param setup - The repo.
 * @returns The step.
 */
function mergeStep(setup: GithubSetup): Step {
  return {
    isDone: () =>
      hasSettings({
        found: readGithub({ path: "", repo: setup }),
        settings: MERGE_SETTINGS,
      }),
    name: "merge settings",
    run: () => {
      writeGithub({
        body: MERGE_SETTINGS,
        method: "PATCH",
        path: "",
        repo: setup,
      });
    },
  };
}

/**
 * Describes the push.
 *
 * - Over HTTPS it signs in through `gh`, so it works with no login of git's
 *   own.
 *
 * @param setup - The repo.
 * @returns The step.
 */
function pushStep(setup: GithubSetup): Step {
  const { dir, run } = setup;

  return {
    isDone: () => holdsFirstCommit(setup),
    name: "push to main",
    run: () => {
      runGit({
        args: [
          "-c",
          "credential.helper=",
          "-c",
          "credential.helper=!gh auth git-credential",
          "push",
          "--set-upstream",
          "origin",
          "main",
        ],
        dir,
        run,
      });
    },
  };
}

/**
 * Describes the remote.
 *
 * @param setup - The repo.
 * @returns The step.
 * @throws {@link CreateError} When `origin` is some other repo.
 */
function remoteStep({ dir, repoName, run }: GithubSetup): Step {
  const slug = `${OWNER}/${repoName}`;

  return {
    isDone: () => {
      const { status, stdout } = run({
        args: ["remote", "get-url", "origin"],
        command: "git",
        cwd: dir,
      });

      if (status !== 0) {
        return false;
      }

      const url = stdout.trim().replace(/\.git$/u, "");

      if (!url.endsWith(`/${slug}`) && !url.endsWith(`:${slug}`)) {
        throw new CreateError(`origin is ${url}, not ${slug}`);
      }

      return true;
    },
    name: "origin remote",
    run: () => {
      const protocol = runOrThrow({
        args: ["config", "get", "git_protocol", "--host", "github.com"],
        command: "gh",
        cwd: dir,
        run,
      });

      const start =
        protocol === "ssh" ? "git@github.com:" : "https://github.com/";

      runGit({
        args: ["remote", "add", "origin", `${start}${slug}.git`],
        dir,
        run,
      });
    },
  };
}

/**
 * Describes the repo on GitHub.
 *
 * - One that's already there is used only when this command could have made it:
 *   of the same visibility, and empty or holding this first commit.
 *
 * @param setup - The repo.
 * @returns The step.
 * @throws {@link CreateError} When another repo has the name.
 */
function repoStep(setup: GithubSetup): Step {
  const { dir, isPublic, repoName, run } = setup;
  const slug = `${OWNER}/${repoName}`;

  return {
    isDone: () => {
      const found = readGithub({ path: "", repo: setup });

      if (found === undefined) {
        return false;
      }

      // GitHub answers for a renamed repo under its old name too, in any case.
      if (found.full_name !== slug) {
        throw new CreateError(
          `${slug} is on GitHub as ${String(found.full_name)}`
        );
      }

      if (found.private === isPublic) {
        throw new CreateError(
          `${slug} is already on GitHub, and is ` +
            (isPublic ? "private" : "public")
        );
      }

      const branches = readGithub({ path: "branches", repo: setup });

      if (
        Array.isArray(branches) &&
        branches.length > 0 &&
        !holdsFirstCommit(setup)
      ) {
        throw new CreateError(
          `${slug} is already on GitHub, with other commits`
        );
      }

      return true;
    },
    name: "GitHub repo",
    run: () => {
      runOrThrow({
        args: ["repo", "create", slug, isPublic ? "--public" : "--private"],
        command: "gh",
        cwd: dir,
        run,
      });
    },
  };
}

/**
 * Describes the ruleset that protects `main`.
 *
 * @param setup - The repo.
 * @returns The step.
 */
function rulesetStep(setup: GithubSetup): Step {
  return {
    isDone: () => {
      const rulesets = readGithub({ path: "rulesets", repo: setup });

      return (
        Array.isArray(rulesets) &&
        (rulesets as { name: string }[]).some(
          ({ name }) => name === RULESET_NAME
        )
      );
    },
    name: "ruleset for main",
    run: () => {
      writeGithub({
        body: JSON.parse(
          readFileSync(path.join(setup.dir, RULESET_PATH), "utf8")
        ) as object,
        method: "POST",
        path: "rulesets",
        repo: setup,
      });
    },
  };
}

/**
 * Runs git in the repo.
 *
 * @returns What it printed.
 * @throws {@link CreateError} When it fails.
 */
function runGit({
  args,
  dir,
  run,
}: {
  /** The arguments after `git`. */
  args: string[];

  /** The repo. */
  dir: string;

  /** Runs commands. */
  run: RunCommand;
}): string {
  return runOrThrow({ args, command: "git", cwd: dir, run });
}

/**
 * Describes what the workflows' token may do.
 *
 * @param setup - The repo.
 * @returns The step.
 */
function workflowStep(setup: GithubSetup): Step {
  const route = "actions/permissions/workflow";

  return {
    isDone: () =>
      hasSettings({
        found: readGithub({ path: route, repo: setup }),
        settings: WORKFLOW_SETTINGS,
      }),
    name: "workflow permissions",
    run: () => {
      writeGithub({
        body: WORKFLOW_SETTINGS,
        method: "PUT",
        path: route,
        repo: setup,
      });
    },
  };
}
