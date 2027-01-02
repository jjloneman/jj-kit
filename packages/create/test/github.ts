/*
 * Stands in for GitHub, in memory: it answers the `gh` commands and the push,
 * and lets every other command through, so no test reaches the network.
 */

import type { RunCommand } from "../src/command.ts";

/** What GitHub holds, which a test may set up and read. */
export type GithubState = {
  /** Who `gh` is signed in as. */
  login: string;

  /** How `gh` clones. */
  protocol: "https" | "ssh";

  /** The one repo, once it's made. */
  repo?: StoredRepo;
};

/** A repo, as GitHub keeps it. */
export type StoredRepo = {
  /** The commits on `main`, the first one first. */
  commits: string[];

  /** Its full name. */
  full_name: string;

  /** Its labels. */
  labels: StoredLabel[];

  /** Whether only its owner can read it. */
  private: boolean;

  /** Its rulesets. */
  rulesets: Record<string, unknown>[];

  /** Its settings. */
  settings: Record<string, unknown>;

  /** What its workflows' token may do. */
  workflow: Record<string, unknown>;
};

/** What `gh` or the push is answered with. */
type Answer = ReturnType<RunCommand>;

/** What `gh` was asked. */
type Request = {
  /** The body it sent. */
  body: Record<string, unknown>;

  /** The HTTP method. */
  method: string;

  /** The path after the repo's own. */
  path: string;
};

/** A label, as GitHub keeps it. */
type StoredLabel = {
  /** Its color. */
  color: string;

  /** What it's for. */
  description: string;

  /** Its name. */
  name: string;
};

/** The labels GitHub gives each new repo. */
const DEFAULT_LABELS = [
  "bug",
  "documentation",
  "duplicate",
  "enhancement",
  "good first issue",
  "help wanted",
  "invalid",
  "question",
  "wontfix",
];

/**
 * Makes a repo as GitHub makes a new one.
 *
 * @param values - What differs from an empty public repo named `demo`.
 * @returns The repo.
 */
export function makeStoredRepo(values: Partial<StoredRepo> = {}): StoredRepo {
  return {
    commits: [],
    full_name: "jjloneman/demo",
    labels: DEFAULT_LABELS.map((name) => ({
      color: "ededed",
      description: "",
      name,
    })),
    private: false,
    rulesets: [],
    settings: { allow_merge_commit: true, allow_squash_merge: true },
    workflow: {
      can_approve_pull_request_reviews: false,
      default_workflow_permissions: "read",
    },
    ...values,
  };
}

/**
 * Makes the function that runs commands against the stand-in.
 *
 * @returns The function.
 */
export function standInForGithub({
  run,
  state,
}: {
  /** Runs everything else. */
  run: RunCommand;

  /** What GitHub holds, changed in place. */
  state: GithubState;
}): RunCommand {
  return (options) => {
    const { args, command, cwd, input = "{}" } = options;

    if (command === "git" && args.includes("push")) {
      const commits = run({
        args: ["rev-list", "--reverse", "HEAD"],
        command: "git",
        cwd,
      }).stdout;

      if (state.repo === undefined) {
        return refuse("repository not found");
      }

      if (state.repo.rulesets.length > 0) {
        return refuse("push declined due to repository rule violations");
      }

      state.repo.commits = commits.trim().split("\n");

      return answer();
    }

    if (command !== "gh") {
      return run(options);
    }

    const [topic, route = ""] = args;

    if (topic === "config") {
      return answer(state.protocol);
    }

    if (topic === "repo") {
      if (state.repo !== undefined) {
        return refuse("Name already exists on this account");
      }

      state.repo = makeStoredRepo({
        full_name: args[2] ?? "",
        private: args.includes("--private"),
      });

      return answer();
    }

    if (route === "user") {
      return answer(state.login);
    }

    const method = route === "--method" ? (args[2] ?? "") : "GET";
    const url = method === "GET" ? route : (args[3] ?? "");

    return state.repo === undefined
      ? refuse("gh: Not Found (HTTP 404)")
      : answerApi({
          repo: state.repo,
          request: {
            body: JSON.parse(input) as Record<string, unknown>,
            method,
            path: url.split("/").slice(3).join("/"),
          },
        });
  };
}

/**
 * Answers a command that worked.
 *
 * @param stdout - What it prints.
 * @returns The answer.
 */
function answer(stdout = ""): Answer {
  return { status: 0, stderr: "", stdout: `${stdout}\n` };
}

/**
 * Answers one call to the repo's API.
 *
 * @returns The answer.
 */
function answerApi({
  repo,
  request: { body, method, path: route },
}: {
  /** The repo. */
  repo: StoredRepo;

  /** The call. */
  request: Request;
}): Answer {
  const [topic = "", name = ""] = route.split(/[/?]/u);

  switch (`${method} ${topic}`) {
    case "GET ": {
      return answer(
        JSON.stringify({
          ...repo.settings,
          full_name: repo.full_name,
          private: repo.private,
        })
      );
    }
    case "GET actions": {
      return answer(JSON.stringify(repo.workflow));
    }
    case "GET branches": {
      return answer(
        JSON.stringify(repo.commits.length > 0 ? [{ name: "main" }] : [])
      );
    }
    case "GET commits": {
      if (repo.commits.length === 0) {
        return refuse("gh: Git Repository is empty. (HTTP 409)");
      }

      return repo.commits.includes(name)
        ? answer(JSON.stringify({ sha: name }))
        : refuse(`gh: No commit found for SHA: ${name} (HTTP 422)`);
    }
    case "GET labels": {
      return answer(JSON.stringify(repo.labels));
    }
    case "GET rulesets": {
      return answer(JSON.stringify(repo.rulesets));
    }
    case "PATCH ": {
      repo.settings = { ...repo.settings, ...body };

      return answer();
    }
    case "PATCH labels": {
      const { new_name: newName, ...rest } = body;

      repo.labels = repo.labels.map((label) =>
        label.name === name
          ? { ...label, ...rest, name: String(newName) }
          : label
      );

      return answer();
    }
    case "POST labels": {
      repo.labels.push(body as StoredLabel);

      return answer();
    }
    case "POST rulesets": {
      repo.rulesets.push(body);

      return answer();
    }
    case "PUT actions": {
      repo.workflow = body;

      return answer();
    }
    default: {
      throw new Error(`the stand-in has no ${method} ${route}`);
    }
  }
}

/**
 * Answers a command that failed.
 *
 * @param stderr - What it says.
 * @returns The answer.
 */
function refuse(stderr: string): Answer {
  return { status: 1, stderr: `${stderr}\n`, stdout: "" };
}
