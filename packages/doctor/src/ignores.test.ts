import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";

import {
  ENV,
  FULL_IGNORE,
  git,
  makeRepo,
  removeRepos,
  reportOn,
} from "../test/fixture.ts";
import { PROCESS_TIMEOUT_MS } from "../test/timeouts.ts";
import * as runner from "./git.ts";
import { IGNORE_RULES } from "./ignore-rules.ts";
import { type IgnoreReport, readIgnores, reportIgnores } from "./ignores.ts";
import { PIECES } from "./pieces.ts";
import { loadRepo } from "./repo.ts";

/** The skip list, as the failures name it. */
const LIST = "package.json's jj-kit.skip";

/** Takes the steps that change a `.gitignore`. */
function follow({
  dir,
  steps,
}: {
  /** The repo. */
  dir: string;

  /** The steps, as the report gives them. */
  steps: string[];
}): void {
  let file = "";
  let index = 0;

  for (const step of steps) {
    const change =
      /^(?<verb>keep|remove) this line \w+ (?<from>.+), now line (?<at>\d+)/u.exec(
        step
      );

    if (change !== null) {
      file = path.join(dir, String(change.groups?.from));
      index = Number(change.groups?.at) - 1;
    } else if (step.startsWith("add this as line 1 of .gitignore: ")) {
      file = path.join(dir, ".gitignore");
      index = 0;
    }

    const lines = readFileSync(file, "utf8").split("\n");

    if (change === null) {
      lines.splice(index, 0, step.slice(step.indexOf(": ") + 2));
    } else if (change.groups?.verb === "remove") {
      lines.splice(index, 1);
    }

    index += change?.groups?.verb === "remove" ? 0 : 1;

    writeFileSync(file, lines.join("\n"));
  }
}

/**
 * Judges a repo's ignore rules.
 *
 * @returns Each rule's report, by its name.
 */
function judge({
  dir,
  env = ENV,
}: {
  /** The repo. */
  dir: string;

  /** The command's environment. */
  env?: NodeJS.ProcessEnv;
}): Record<string, IgnoreReport> {
  const reports = reportIgnores({
    ignores: readIgnores({ env, repo: loadRepo(dir) }),
    skips: new Map(),
  });

  return Object.fromEntries(reports.map((report) => [report.name, report]));
}

/**
 * Makes a repo that tracks every one of its files.
 *
 * @param files - Its files' text, by path from its root.
 * @returns Its root.
 */
function makeTracked(files: Record<string, string>): string {
  const dir = makeRepo(files);

  git({ args: ["add", "--all", "--force"], cwd: dir });

  return dir;
}

describe("the default ignore rules", () => {
  test("share no name with a piece, and none is listed twice", () => {
    // Given - every name the skip list takes
    const names = [...PIECES, ...IGNORE_RULES].map(({ name }) => name);

    // When - the names are made unique

    // Then - none is lost
    expect(new Set(names).size).toBe(names.length);
  });

  test("each have a row in the README's table, in the same order", () => {
    // Given - the README's table of rules
    const readme = readFileSync(
      path.join(import.meta.dirname, "../README.md"),
      "utf8"
    );

    const [, section = ""] = readme.split("### The rules\n");
    const [table = ""] = section.split("\n- ");

    // When - its first column is read
    const rows = [...table.matchAll(/^\| `(?<name>[^`]+)`/gmu)];

    // Then - it's the list
    expect(rows.map(({ groups }) => groups?.name)).toEqual(
      IGNORE_RULES.map(({ name }) => name)
    );
  });

  test("are all in place in jj-kit itself", () => {
    // Given - this repo, which the command refuses to report on
    const dir = path.resolve(import.meta.dirname, "../../..");

    // When - its rules are judged
    const states = Object.values(judge({ dir })).map(
      ({ name, state }) => `${name} ${state}`
    );

    // Then - every rule applies and holds
    expect(states).toEqual(IGNORE_RULES.map(({ name }) => `${name} in-place`));
  });
});

describe("whether a rule is in place", () => {
  afterEach(removeRepos);

  test.each([
    {
      description: "the rule itself",
      ignore: ".vscode/settings.json\n",
      state: "in-place",
    },
    {
      description: "a wider rule",
      ignore: ".vscode/\n",
      state: "in-place",
    },
    {
      description: "a rule let back in",
      ignore: ".vscode/*\n!.vscode/settings.json\n",
      state: "to-fix",
    },
    {
      description: "no rule",
      ignore: "",
      state: "to-fix",
    },
  ])("reads $description as $state", ({ ignore, state }) => {
    // Given - a repo with that .gitignore
    const dir = makeRepo({ ".gitignore": ignore });

    // When - it's judged

    // Then - the rule has that state
    expect(judge({ dir })[".vscode/settings.json"]?.state).toBe(state);
  });

  test("counts neither the machine's list nor the clone's own", () => {
    // Given - the rule in both places other clones don't have
    const dir = makeRepo({ ".gitignore": "", excludes: ".vscode/\n" });
    const config = path.join(dir, "config");

    writeFileSync(
      config,
      `[core]\n\texcludesFile = ${path.join(dir, "excludes")}\n`
    );

    mkdirSync(path.join(dir, ".git/info"));
    writeFileSync(path.join(dir, ".git/info/exclude"), ".DS_Store\n");

    // When - it's judged with that config
    const reports = judge({ dir, env: { ...ENV, GIT_CONFIG_GLOBAL: config } });

    // Then - neither rule counts
    expect(reports[".vscode/settings.json"]?.state).toBe("to-fix");

    expect(reports[".DS_Store"]).toMatchObject({
      next: ["add this line to .gitignore: .DS_Store"],
      state: "to-fix",
    });
  });

  test("counts a rule the clone's own list hides", () => {
    // Given - a repo with every rule, whose clone ignores a parent folder
    const dir = makeRepo({});

    mkdirSync(path.join(dir, ".git/info"));
    writeFileSync(path.join(dir, ".git/info/exclude"), ".claude/\n");

    // When - it's judged

    // Then - the rule under it is still in place
    expect(judge({ dir })[".claude/worktrees/"]?.state).toBe("in-place");
  });

  test("counts a folder's own .gitignore only when it's committed", () => {
    // Given - a folder that ignores all it holds, itself included
    const dir = makeRepo({ ".gitignore": "", ".vscode/.gitignore": "*\n" });

    // When - it's judged before and after that file is committed
    const before = judge({ dir })[".vscode/settings.json"]?.state;

    git({ args: ["add", "--force", ".vscode/.gitignore"], cwd: dir });

    const after = judge({ dir })[".vscode/settings.json"]?.state;

    // Then - only the committed one counts
    expect([before, after]).toEqual(["to-fix", "in-place"]);
  });

  test("counts no .gitignore the clone's own list hides", () => {
    // Given - a folder's .gitignore with the rule, ignored by the clone alone
    const dir = makeRepo({
      ".gitignore": "",
      ".vscode/.gitignore": "settings.json\n",
    });

    mkdirSync(path.join(dir, ".git/info"));
    writeFileSync(path.join(dir, ".git/info/exclude"), ".vscode/\n");

    // When - it's judged

    // Then - the rule is missing, as in any other clone
    expect(judge({ dir })[".vscode/settings.json"]?.state).toBe("to-fix");
  });

  test("answers when a tracked .gitignore's folder is a file here", () => {
    // Given - a repo that tracks a folder now replaced by a file
    const dir = makeTracked({ "x/.gitignore": "a\n" });

    rmSync(path.join(dir, "x"), { recursive: true });
    writeFileSync(path.join(dir, "x"), "");

    // When - it's judged

    // Then - the rules are read without it
    expect(judge({ dir })[".DS_Store"]?.state).toBe("in-place");
  });

  test("reads a rule under what's a file here", () => {
    // Given - a repo with a file by the name of a rule's folder
    const dir = makeRepo({ ".claude": "" });

    // When - it's judged

    // Then - the rule is judged as any other
    expect(judge({ dir })[".claude/worktrees/"]?.state).toBe("in-place");
  });

  test("asks about a nested file, and in the case Linux would", () => {
    // Given - a rule for the root alone, and one in another case
    const rooted = makeRepo({ ".gitignore": "/.DS_Store\n" });
    const lower = makeRepo({ ".gitignore": ".ds_store\n" });

    git({ args: ["config", "core.ignoreCase", "true"], cwd: lower });

    // When - they're judged
    const states = [rooted, lower].map(
      (dir) => judge({ dir })[".DS_Store"]?.state
    );

    // Then - neither covers every .DS_Store
    expect(states).toEqual(["to-fix", "to-fix"]);
  });

  test.each([
    {
      description: "a folder an allowlist lets in",
      ignore: ["/*", "!/src/", "!/package.json"],
      next: ["src/ too, which line 2 of .gitignore lets back in: !/src/"],
    },
    {
      description: "what's in one",
      ignore: ["*", "!*/", "!src/**", "!package.json"],
      next: ["src/ too, which line 3 of .gitignore lets back in: !src/**"],
    },
    {
      description: "one let in after the rule and a line for every file",
      ignore: ["*.log", "*", "!*/", "!src/**", "!package.json"],
      next: ["src/ too, which line 4 of .gitignore lets back in: !src/**"],
    },
    {
      description: "one let in after a line for every name with a dot",
      ignore: ["*.*", "!src/**", "!*.json"],
      next: ["src/ too, which line 2 of .gitignore lets back in: !src/**"],
    },
    {
      description: "one in another, let in by a line of its own",
      ignore: ["*", "!*/", "!src/**", "!src/lib/**", "!package.json"],
      next: [
        "src/ too, which line 3 of .gitignore lets back in: !src/**",
        "src/lib/ too, which line 4 of .gitignore lets back in: !src/lib/**",
      ],
    },
    {
      description: "one two lines let in, and one in it that only one does",
      ignore: ["*", "!*/", "!src/**", "!src/*.*", "!package.json"],
      next: [
        "src/ too, which line 4 of .gitignore lets back in: !src/*.*",
        "src/lib/ too, which line 3 of .gitignore lets back in: !src/**",
      ],
    },
    {
      description: "one no line is for",
      ignore: ["/*.log", "/*/*/*.log"],
      next: ["src/ too"],
    },
  ])("asks in the repo's own folders: $description", ({ ignore, next }) => {
    // Given - a repo whose .gitignore covers a folder it doesn't know
    const dir = makeTracked({
      ".gitignore": `${ignore.join("\n")}\n`,
      "package.json": "{}",
      "src/a.log": "",
      "src/lib/a.js": "",
    });

    // When - it's judged

    // Then - each folder is named, with the line that lets it in
    expect(judge({ dir })["*.log"]).toMatchObject({
      next: [
        ...next.map((step) => `ignore *.log in ${step}`),
        "git rm --cached -- src/a.log",
      ],
      reason: "not ignored in every folder, and tracked",
      state: "to-fix",
      tracked: ["src/a.log"],
    });
  });

  test("names the line that lets in a folder over the one to fix", () => {
    // Given - an allowlist that ignores logs beside a folder, but not in it
    const dir = makeTracked({
      ".gitignore": "/*\n!/src/\n!/package.json\n/src/*.log\n",
      "package.json": "{}",
      "src/a.js": "",
      "src/lib/a.js": "",
    });

    // When - it's judged

    // Then - it's the line for the folder above
    expect(judge({ dir })["*.log"]?.next).toEqual([
      "ignore *.log in src/lib/ too, " +
        "which line 2 of .gitignore lets back in: !/src/",
    ]);
  });

  test.each([
    { description: "for one name", ignore: ["!/src/demo.*"], kept: "demo.log" },
    {
      description: "for names a sample could have",
      ignore: ["!/src/sample*"],
      kept: "sample-1.log",
    },
    {
      description: "for names with a dash",
      ignore: ["!/src/*-*"],
      kept: "build-1.log",
    },
  ])("keeps a file let in by a line $description", ({ ignore, kept }) => {
    // Given - an allowlist whose own line lets in one log of a folder to fix
    const dir = makeTracked({
      ".gitignore": `/*\n!/src/\n!/package.json\n${ignore.join("\n")}\n`,
      [`src/${kept}`]: "",
      "package.json": "{}",
      "src/a.log": "",
    });

    // When - it's judged

    // Then - only the other log is to stop being tracked
    expect(judge({ dir })["*.log"]?.tracked).toEqual(["src/a.log"]);
  });

  test("asks about a dotfile as one", () => {
    // Given - a repo that ignores every dotfile, but nothing in one folder
    const dir = makeTracked({
      ".gitignore": ".*\n!.gitignore\n!src/**\n",
      "package.json": "{}",
      "src/a.js": "",
    });

    // When - it's judged

    // Then - the line for every dotfile isn't one for this one
    expect(judge({ dir })[".DS_Store"]?.next).toEqual([
      "ignore .DS_Store in src/ too, " +
        "which line 3 of .gitignore lets back in: !src/**",
    ]);
  });

  test.each([
    {
      description: "logs, let in by a line for lettered names",
      ignore: ["/*", "!/src/", "!/package.json", "/src/*", "!/src/[a-z]*"],
      name: "*.log",
      next: "which line 5 of .gitignore lets back in: !/src/[a-z]*",
    },
    {
      description: "a dotfile, let in after a line for lettered ones",
      ignore: [".[A-Za-z]*", "!.gitignore", "!src/**"],
      name: ".DS_Store",
      next: "which line 3 of .gitignore lets back in: !src/**",
    },
  ])("asks about an everyday name: $description", ({ ignore, name, next }) => {
    // Given - a repo whose own line is for names that start with a letter
    const dir = makeTracked({
      ".gitignore": `${ignore.join("\n")}\n`,
      "package.json": "{}",
      "src/a.js": "",
    });

    // When - it's judged

    // Then - the folder is named
    expect(judge({ dir })[name]?.next).toEqual([
      `ignore ${name} in src/ too, ${next}`,
    ]);
  });

  test("asks in a folder whose line that names the file is undone", () => {
    // Given - an allowlist that ignores the logs it let in, then lets all in
    const dir = makeTracked({
      ".gitignore":
        "/*\n!/src/\n!/package.json\n!/src/*.log\n/src/*\n!/src/**\n",
      "package.json": "{}",
      "src/a.log": "",
    });

    // When - it's judged

    // Then - that line no longer lets them in on purpose
    expect(judge({ dir })["*.log"]).toMatchObject({
      next: [
        "ignore *.log in src/ too, " +
          "which line 6 of .gitignore lets back in: !/src/**",
        "git rm --cached -- src/a.log",
      ],
      tracked: ["src/a.log"],
    });
  });

  test("asks in a folder whose own line for every file is undone", () => {
    // Given - a package that ignores every file again, then lets them in
    const dir = makeTracked({
      ".gitignore": "/*\n!*/\n*.log\n",
      "p/.gitignore": "*\n!*\n",
      "p/a.js": "",
      "package.json": "{}",
    });

    // When - it's judged

    // Then - the root's rule doesn't reach that package
    expect(judge({ dir })["*.log"]?.next).toEqual([
      "ignore *.log in p/ too, which line 2 of p/.gitignore lets back in: !*",
    ]);
  });

  test("keeps what's let in on purpose beside a folder that isn't", () => {
    // Given - one line that lets in two folders, one of them after the rule
    const dir = makeTracked({
      ".gitignore": "*.log\n/p/*\n!/p/fixtures/\n!**/fixtures/**\n",
      "fixtures/a.log": "",
      "p/fixtures/a.js": "",
      "package.json": "{}",
    });

    // When - it's judged

    // Then - only the other folder is named, and the log stays tracked
    expect(judge({ dir })["*.log"]).toMatchObject({
      next: [
        "ignore *.log in p/fixtures/ too, " +
          "which line 4 of .gitignore lets back in: !**/fixtures/**",
      ],
      tracked: [],
    });
  });

  test.each([
    { description: "after the rule", ignore: ["*.log", "!fixtures/**"] },
    {
      description: "after the rule, in an allowlist",
      ignore: ["/*", "*.log", "!/fixtures/", "!/fixtures/**"],
    },
    {
      description: "by the file's name, in an allowlist",
      ignore: ["/*", "!/fixtures/", "!/fixtures/*.log"],
    },
    {
      description: "by the file's name, then a line for lettered ones",
      ignore: ["/*", "!/fixtures/", "!/fixtures/*.log", "!/fixtures/[a-z]*"],
    },
    {
      description: "by the file's name, before a line for the folder over it",
      ignore: ["!/fixtures/*.log", "/*", "!/fixtures/"],
    },
    {
      description: "by the file's name, before lines for the folder and more",
      ignore: ["!/fixtures/*.log", "/*", "!/fixtures/", "!/fixtures/[a-z]*"],
    },
    {
      description: "after the rule and a line that misses the file",
      ignore: ["*.log", "*-*", "!fixtures/**"],
    },
    {
      description: "by a line that matches an everyday name",
      ignore: ["*.log", "!*a*"],
    },
  ])("leaves out a folder let in on purpose: $description", ({ ignore }) => {
    // Given - a repo that keeps its sample logs
    const dir = makeTracked({
      ".gitignore": `${ignore.join("\n")}\n`,
      "fixtures/a.log": "",
      "package.json": "{}",
    });

    // When - it's judged

    // Then - the rule is in place, and none is to stop being tracked
    expect(judge({ dir })["*.log"]).toMatchObject({
      state: "in-place",
      tracked: [],
    });
  });

  test.each([
    {
      description: "last",
      ignore: ["!/fixtures/**", "!/fixtures/**/*.log"],
    },
    {
      description: "before one for every file",
      ignore: ["!/fixtures/**/*.log", "!/fixtures/**"],
    },
  ])("leaves out a subfolder a line names logs in: $description", (row) => {
    // Given - an allowlist whose line for every file lets the subfolder in
    const dir = makeTracked({
      ".gitignore": `*\n!/package.json\n!/fixtures/\n${row.ignore.join("\n")}\n`,
      "fixtures/a.log": "",
      "fixtures/lib/b.log": "",
      "package.json": "{}",
    });

    // When - it's judged

    // Then - the rule is in place, and none is to stop being tracked
    expect(judge({ dir })["*.log"]).toMatchObject({
      state: "in-place",
      tracked: [],
    });
  });

  test("leaves out a subfolder that a nested file's line names logs in", () => {
    // Given - a folder whose own allowlist lets the subfolder in after its logs
    const dir = makeTracked({
      ".gitignore": "/*\n!/package.json\n!/src/\n",
      "package.json": "{}",
      "src/.gitignore": "!/lib/*.log\n/*\n!/lib/\n!.gitignore\n",
      "src/lib/a.log": "",
    });

    // When - it's judged

    // Then - the rule is in place, and none is to stop being tracked
    expect(judge({ dir })["*.log"]).toMatchObject({
      state: "in-place",
      tracked: [],
    });
  });

  test("names the line that lets a file back in", () => {
    // Given - a nested .gitignore that undoes the root's rule
    const dir = makeRepo({ ".vscode/.gitignore": "# ours\n!settings.json\n" });

    // When - it's judged

    // Then - the step is to remove that line
    expect(judge({ dir })[".vscode/settings.json"]).toEqual({
      name: ".vscode/settings.json",
      next: [
        "remove this line from .vscode/.gitignore, now line 2: !settings.json",
      ],
      reason: "not ignored",
      state: "to-fix",
      tracked: [],
    });
  });

  test("also adds the rule when only the line to remove names the file", () => {
    // Given - a line that lets a file back in, with no rule before it
    const dir = makeTracked({
      ".gitignore": "!.vscode/settings.json\n",
      ".vscode/settings.json": "{}",
    });

    // When - it's judged

    // Then - one run gives every step, the tracked file's included
    expect(judge({ dir })[".vscode/settings.json"]?.next).toEqual([
      "remove this line from .gitignore, now line 1: !.vscode/settings.json",
      "add this line to .gitignore: .vscode/settings.json",
      expect.stringMatching(/^back up /u),
      "git rm --cached -- .vscode/settings.json",
    ]);
  });

  test("asks for a tool's output only beside a package that has the tool", () => {
    // Given - a workspace whose one package builds, and tracks what looks like
    // build output elsewhere
    const dir = makeTracked({
      ".gitignore": "",
      "fixtures/dist/a.js": "",
      "package.json": '{ "workspaces": ["packages/*"] }',
      "packages/[a]/dist/a.js": "",
      "packages/[a]/package.json": '{ "devDependencies": { "tsdown": "1" } }',
      "packages/a/dist/a.js": "",
    });

    // When - it's judged
    const reports = judge({ dir });

    // Then - only that package's output counts
    expect(reports["dist/"]).toMatchObject({
      next: [
        String.raw`add this line to .gitignore: /packages/\[a\]/dist/`,
        "git --literal-pathspecs rm -r --cached -- 'packages/[a]/dist'",
      ],
      tracked: ["packages/[a]/dist/a.js"],
    });

    expect(reports["coverage/"]).toMatchObject({
      reason: "no test coverage tool",
      state: "not-applicable",
    });
  });

  test("leaves out a package outside the repo, which git can't judge", () => {
    // Given - a repo whose workspace reaches the folder beside it
    const outer = makeRepo({
      "beside/package.json": '{ "devDependencies": { "vite": "1" } }',
      "repo/.gitignore": FULL_IGNORE,
      "repo/package.json": '{ "workspaces": ["../beside"] }',
    });

    const dir = path.join(outer, "repo");

    git({ args: ["init", "--quiet"], cwd: dir });

    // When - it's judged

    // Then - that package's tool asks for nothing here
    expect(judge({ dir })["dist/"]?.state).toBe("not-applicable");
  });

  test("leaves out a package in a submodule, which has its own rules", () => {
    // Given - a repo whose workspace reaches into a submodule
    const dir = makeRepo({
      ".gitmodules": '[submodule "sub"]\n\tpath = sub\n\turl = ../sub\n',
      "package.json": '{ "workspaces": ["sub/*"] }',
      "sub/a/package.json": '{ "devDependencies": { "vite": "1" } }',
    });

    // When - it's judged

    // Then - that package's tool asks for nothing here
    expect(judge({ dir })["dist/"]?.state).toBe("not-applicable");
  });

  test("reads a rule for a folder that's a link here", () => {
    // Given - a repo whose node_modules is a link
    const dir = makeRepo({ "package.json": "{}" });

    symlinkSync(tmpdir(), path.join(dir, "node_modules"));

    // When - it's judged

    // Then - the rule is judged as any other
    expect(judge({ dir })["node_modules/"]?.state).toBe("in-place");
  });

  test("isn't hidden by a .gitignore no other clone has", () => {
    // Given - a repo with every rule, and a folder that ignores itself
    const dir = makeRepo({ ".vscode/.gitignore": "*\n" });

    // When - it's judged

    // Then - the root's rule still counts
    expect(judge({ dir })[".vscode/settings.json"]?.state).toBe("in-place");
  });

  test("is read from a relative temporary folder, left empty", () => {
    // Given - a temporary folder named from where the command runs
    const dir = makeRepo({ "tmp/keep": "" });

    vi.stubEnv("TMPDIR", path.relative(process.cwd(), path.join(dir, "tmp")));

    // When - it's judged
    const { state } = judge({ dir })[".DS_Store"] ?? {};

    vi.unstubAllEnvs();

    // Then - it answers, and nothing is left there
    expect(state).toBe("in-place");
    expect(readdirSync(path.join(dir, "tmp"))).toEqual(["keep"]);
  });
});

describe("a tracked file", () => {
  afterEach(removeRepos);

  test("is reported though the rule is in place", () => {
    // Given - a repo that ignores its settings and still tracks them
    const dir = makeTracked({ ".vscode/settings.json": "{}" });

    // When - it's judged

    // Then - the steps back it up and stop tracking it
    expect(judge({ dir })[".vscode/settings.json"]).toEqual({
      name: ".vscode/settings.json",
      next: [
        expect.stringMatching(/^back up \.vscode\/settings\.json first: /u),
        "git rm --cached -- .vscode/settings.json",
      ],
      reason: "tracked",
      state: "to-fix",
      tracked: [".vscode/settings.json"],
    });
  });

  test("passes when the repo lets it back in on purpose", () => {
    // Given - a rule with an exception for fixtures, which are tracked
    const dir = makeTracked({
      ".gitignore": `${FULL_IGNORE}!fixtures/*.log\n`,
      "fixtures/a.log": "",
      "package.json": "{}",
    });

    // When - it's judged

    // Then - nothing is left to fix
    expect(judge({ dir })["*.log"]?.state).toBe("in-place");
  });

  test("is reported beside a .gitignore no other clone has", () => {
    // Given - a tracked log in a folder that ignores itself
    const dir = makeTracked({ "package.json": "{}", "tool/a.log": "" });

    writeFileSync(path.join(dir, "tool/.gitignore"), "*\n");

    // When - it's judged

    // Then - it isn't taken for one let back in
    expect(judge({ dir })["*.log"]?.tracked).toEqual(["tool/a.log"]);
  });

  test.each([
    {
      description: "a file by a pattern",
      files: { "x/a.log": "", "y/b.log": "" },
      ignore: "# ours\n!y/*.log\n!x/*.log\n",
      lines: ["*.log"],
      name: "*.log",
    },
    {
      description: "a file in another package's folder",
      files: { "p/a/dist/keep.js": "" },
      ignore: "p/a/dist/*\n!p/a/dist/keep.js\n",
      lines: ["/p/b/dist/*"],
      name: "dist/",
    },
    {
      description: "a file in the folder that lacks the rule",
      files: { "p/a/dist/keep.js": "" },
      ignore: "/p/b/dist/\n!p/a/dist/keep.js\n",
      lines: ["/p/a/dist/*"],
      name: "dist/",
    },
    {
      description: "files deeper in that folder",
      files: { "p/a/dist/[x]/y/a.js": "", "p/a/dist/[x]/y/b.js": "" },
      ignore: "/p/b/dist/\n!*.js\n",
      lines: [
        "/p/a/dist/*",
        String.raw`!/p/a/dist/\[x\]/`,
        String.raw`/p/a/dist/\[x\]/*`,
        String.raw`!/p/a/dist/\[x\]/y/`,
        String.raw`/p/a/dist/\[x\]/y/*`,
      ],
      name: "dist/",
    },
    {
      description: "a file by its folder",
      files: { "p/a/dist/types/a.d.ts": "" },
      ignore: "/p/b/dist/\n!/p/a/dist/types/\n",
      lines: ["/p/a/dist/*"],
      name: "dist/",
    },
    {
      description: "a file through its folder's own .gitignore",
      files: { "p/a/dist/.gitignore": "!a.js\n", "p/a/dist/a.js": "" },
      ignore: "/p/b/dist/\n",
      lines: ["/p/a/dist/*"],
      name: "dist/",
    },
  ])(
    "stays kept once the missing rule is added: $description",
    ({ files, ignore, lines, name }) => {
      // Given - two packages that build, a file let in, and a rule missing
      const vite = '{ "devDependencies": { "vite": "1" } }';

      const dir = makeTracked({
        ".gitignore": ignore,
        "p/a/package.json": vite,
        "p/b/package.json": vite,
        "package.json": '{ "workspaces": ["p/*"] }',
        ...files,
      });

      // When - it's judged, then judged again with its steps taken
      const before = judge({ dir })[name];

      writeFileSync(
        path.join(dir, ".gitignore"),
        `${lines.join("\n")}\n${ignore}`
      );

      // Then - each step adds a line at the top, and nothing is left
      expect(before).toMatchObject({
        next: lines.map(
          (line, index) =>
            `add this as line ${String(index + 1)} of .gitignore: ${line}`
        ),
        reason: "not ignored",
        tracked: [],
      });

      expect(judge({ dir })[name]?.state).toBe("in-place");
    }
  );

  test.each([
    {
      description: "a folder on the way to it",
      files: { "dist/types/a.d.ts": "" },
      ignore: ["dist/*", "!dist/**", "!/dist/types/*.d.ts"],
      name: "dist/",
      next: [
        "remove this line from .gitignore, now line 2: !dist/**",
        "put this line in its place: !/dist/types/",
        "put this line right below that: /dist/types/*",
      ],
    },
    {
      description: "a folder, after the file's own line",
      files: { "dist/types/a ": "" },
      ignore: ["dist/*", String.raw`!/dist/types/a\ `, "!/dist/*"],
      name: "dist/",
      next: [
        "remove this line from .gitignore, now line 3: !/dist/*",
        "put this line in its place: !/dist/types/",
        "put this line right below that: /dist/types/*",
        String.raw`put this line right below that: !/dist/types/a\ `,
      ],
    },
    {
      description: "two folders, by two lines to remove",
      files: { "dist/a/b/c.d.ts": "" },
      ignore: ["dist/*", "!dist/**", "!/dist/*", "!*.d.ts"],
      name: "dist/",
      next: [
        "remove this line from .gitignore, now line 3: !/dist/*",
        "put this line in its place: !/dist/a/",
        "put this line right below that: /dist/a/*",
        "put this line right below that: !/dist/a/b/",
        "put this line right below that: /dist/a/b/*",
        "remove this line from .gitignore, now line 2: !dist/**",
      ],
    },
    {
      description: "a folder, beside a file another line keeps",
      files: { "dist/a.js": "", "dist/types/b.d.ts": "" },
      ignore: ["!/dist/a.js", "!*", "!*.d.ts"],
      name: "dist/",
      next: [
        "keep this line of .gitignore, now line 2: !*",
        "put this line right below that: /dist/*",
        "put this line right below that: !/dist/a.js",
        "put this line right below that: !/dist/types/",
        "put this line right below that: /dist/types/*",
      ],
    },
    {
      description: "a folder, in that folder's own .gitignore",
      files: {
        "dist/.gitignore": "*\n!*\n!/types/*.d.ts\n",
        "dist/types/a.d.ts": "",
      },
      ignore: [],
      name: "dist/",
      next: [
        "remove this line from dist/.gitignore, now line 2: !*",
        "put this line in its place: !/types/",
        "put this line right below that: /types/*",
      ],
    },
    {
      description: "a folder the rule doesn't name",
      files: { "x/a.log": "" },
      ignore: ["*.log", "x/", "!*", "!/x/a.log"],
      name: "*.log",
      next: [
        "keep this line of .gitignore, now line 3: !*",
        "put this line right below that: *.log",
      ],
    },
    {
      description: "a folder whose own name a file's rule matches",
      files: { "x.log/a.log": "" },
      ignore: ["*.log", "!*.log", "!/x.log/a.log"],
      name: "*.log",
      next: [
        "remove this line from .gitignore, now line 2: !*.log",
        "put this line in its place: !/x.log/",
      ],
    },
    {
      description: "a file, by an earlier line",
      files: { "x/a.log": "" },
      ignore: ["*.log", "!/x/a.log", "!*"],
      name: "*.log",
      next: [
        "keep this line of .gitignore, now line 3: !*",
        "put this line right below that: *.log",
        "put this line right below that: !/x/a.log",
      ],
    },
  ])(
    "stays kept once a line that also let in this is undone: $description",
    ({ files, ignore, name, next }) => {
      // Given - a kept file that depends on a line that undoes the rule
      const dir = makeTracked({
        ".gitignore": `${ignore.join("\n")}\n`,
        "package.json": '{ "devDependencies": { "vite": "1" } }',
        ...files,
      });

      // When - it's judged, then judged again with its steps taken
      const before = judge({ dir })[name];

      follow({ dir, steps: before?.next ?? [] });

      // Then - the steps put exact lines in that one's place, or below it
      expect(before).toMatchObject({ next, tracked: [] });
      expect(judge({ dir })[name]?.state).toBe("in-place");
    }
  );

  test.each([
    {
      description: "a pattern in the file's folder",
      files: { ".gitignore": ".vscode/*\n!.vscode/*.json\n" },
      name: ".vscode/settings.json",
      next: [
        "keep this line of .gitignore, now line 2: !.vscode/*.json",
        "put this line right below that: /.vscode/settings.json",
      ],
      other: ".vscode/launch.json",
    },
    {
      description: "a list of what to let in",
      files: { ".gitignore": "*\n!*/\n!*.json\n!.gitignore\n" },
      name: ".vscode/settings.json",
      next: [
        "keep this line of .gitignore, now line 3: !*.json",
        "put this line right below that: /.vscode/settings.json",
      ],
      other: "tsconfig.json",
    },
    {
      description: "a pattern in that folder's own .gitignore",
      files: { ".vscode/.gitignore": "*\n!*.json\n" },
      name: ".vscode/settings.json",
      next: [
        "keep this line of .vscode/.gitignore, now line 2: !*.json",
        "put this line right below that: /settings.json",
      ],
      other: ".vscode/launch.json",
    },
    {
      description: "a name another tracked file has",
      files: {
        ".gitignore": "*\n!*/\n!settings.json\n",
        "config/settings.json": "",
      },
      name: ".vscode/settings.json",
      next: [
        "keep this line of .gitignore, now line 3: !settings.json",
        "put this line right below that: /.vscode/settings.json",
      ],
      other: "a/settings.json",
    },
    {
      description: "everything, behind a line that names the folder",
      files: { ".gitignore": "dist/*\n!*\n!/dist/**\n" },
      name: "dist/",
      next: [
        "remove this line from .gitignore, now line 3: !/dist/**",
        "keep this line of .gitignore, now line 2: !*",
        "put this line right below that: /dist/",
      ],
      other: "src/a.js",
    },
    {
      description: "a pattern, before one that lets in every folder",
      files: { ".gitignore": "!dist*/**\n!*/\n" },
      name: "dist/",
      next: [
        "keep this line of .gitignore, now line 2: !*/",
        "put this line right below that: /dist/",
      ],
      other: "distinct/a.js",
    },
    {
      description: "every folder, in a package's own .gitignore",
      files: {
        ".gitignore": "dist/\n",
        "package.json": '{ "workspaces": ["packages/*"] }',
        "packages/a/.gitignore": "/*\n!*/\n!/src/**\n",
        "packages/a/package.json": '{ "devDependencies": { "vite": "1" } }',
      },
      name: "dist/",
      next: [
        "keep this line of packages/a/.gitignore, now line 2: !*/",
        "put this line right below that: /dist/",
      ],
      other: "packages/a/src/a.js",
    },
    {
      description: "everything, before a line that names the folder",
      files: { ".gitignore": "dist/\n!*\n!dist/\n" },
      name: "dist/",
      next: [
        "remove this line from .gitignore, now line 3: !dist/",
        "keep this line of .gitignore, now line 2: !*",
        "put this line right below that: /dist/",
      ],
      other: "src/a.js",
    },
    {
      description: "every folder, after a line that names what's in the rule's",
      files: { ".gitignore": "dist/\n!dist/**\n!*/\n" },
      name: "dist/",
      next: [
        "keep this line of .gitignore, now line 3: !*/",
        "put this line right below that: /dist/",
        "remove this line from .gitignore, now line 2: !dist/**",
      ],
      other: "src/a.js",
    },
    {
      description: "a folder's name another tracked folder has",
      files: { ".gitignore": "dist/\n!dist/\n", "fixtures/dist/a.js": "" },
      name: "dist/",
      next: [
        "keep this line of .gitignore, now line 2: !dist/",
        "put this line right below that: /dist/",
      ],
      other: "fixtures/dist/b.js",
    },
  ])(
    "keeps a line that lets in more than the rule: $description",
    ({ files, name, next, other }) => {
      // Given - a repo where such a line undoes a rule
      const dir = makeTracked({
        "package.json": '{ "devDependencies": { "vite": "1" } }',
        ...files,
      });

      // When - it's judged, and its steps are taken
      const before = judge({ dir })[name];

      follow({ dir, steps: before?.next ?? [] });

      // Then - the rule is in place, and git still lists another new file
      expect(before?.next).toEqual(next);
      expect(judge({ dir })[name]?.state).toBe("in-place");

      mkdirSync(path.dirname(path.join(dir, other)), { recursive: true });
      writeFileSync(path.join(dir, other), "");

      expect(
        git({
          args: ["ls-files", "--exclude-standard", "--others", "--", other],
          cwd: dir,
        }).trim()
      ).toBe(other);
    }
  );

  test.each([
    { description: "the folder's last", ignore: ["!dist/**", "!dist/"] },
    { description: "the files' last", ignore: ["!dist/", "!dist/**"] },
    { description: "every folder's last", ignore: ["!dist/**", "!*/"] },
    {
      description: "the folder's last, after two others",
      ignore: ["!dist/**", "!/dist/*", "!dist/"],
    },
  ])("isn't kept by lines that undo the rule: $description", ({ ignore }) => {
    // Given - tracked build output, let in by lines that undo the rule
    const dir = makeTracked({
      ".gitignore": `${["dist/", ...ignore].join("\n")}\n`,
      "dist/t/k.js": "",
      "package.json": '{ "devDependencies": { "vite": "1" } }',
    });

    // When - it's judged

    // Then - it's still a file to stop tracking
    expect(judge({ dir })["dist/"]?.tracked).toEqual(["dist/t/k.js"]);
  });

  test("is kept by its own line, whatever else lets in its folder", () => {
    // Given - a package's types, let in by a line for them, and a broad line
    const dir = makeTracked({
      ".gitignore": "p/dist/*\n!*.d.ts\n!**/dist/**\n",
      "p/.gitignore": "!*/\n",
      "p/dist/k.js": "",
      "p/dist/t/k.d.ts": "",
      "p/package.json": '{ "devDependencies": { "vite": "1" } }',
      "package.json": '{ "workspaces": ["p"] }',
    });

    // When - it's judged

    // Then - only the rest of the build output is to stop being tracked
    expect(judge({ dir })["dist/"]?.tracked).toEqual(["p/dist/k.js"]);
  });

  test("gives every line to remove at once, last one first", () => {
    // Given - lines that undo a rule in two places, one of them written twice
    const dir = makeRepo({
      ".gitignore": `${FULL_IGNORE}!/*.log\n!/*.log\n!**/nested/*.log\n`,
      "package.json": "{}",
    });

    // When - it's judged

    // Then - each number still holds once the step before it is taken
    expect(judge({ dir })["*.log"]?.next).toEqual([
      "remove this line from .gitignore, now line 12: !**/nested/*.log",
      "remove this line from .gitignore, now line 11: !/*.log",
      "remove this line from .gitignore, now line 10: !/*.log",
    ]);
  });

  test("passes when it's a submodule the repo declares", () => {
    // Given - three folders that hold a repo, one of them declared
    const dir = makeRepo({
      ".gitmodules": '[submodule "dist"]\n\tpath = dist\n\turl = ../dist\n',
      "package.json": '{ "devDependencies": { "c8": "1", "vite": "1" } }',
    });

    for (const name of [".claude/worktrees/a", "coverage", "dist"]) {
      // A checkout makes each one's folder, which git reads the rule by.
      mkdirSync(path.join(dir, name), { recursive: true });

      git({
        args: [
          "update-index",
          "--add",
          "--cacheinfo",
          `160000,${"1".repeat(40)},${name}`,
        ],
        cwd: dir,
      });
    }

    // When - it's judged
    const reports = judge({ dir });

    // Then - only the other two are left to fix
    expect(reports["dist/"]?.state).toBe("in-place");

    expect(reports["coverage/"]?.next).toEqual([
      "git rm -r --cached -- coverage",
    ]);

    expect(reports[".claude/worktrees/"]?.next).toEqual([
      "git rm -r --cached -- .claude/worktrees",
    ]);
  });

  test("is listed once in a merge conflict", () => {
    // Given - an index with two sides of one file
    const dir = makeRepo({ "a.log": "", "package.json": "{}" });

    const sha = git({
      args: ["hash-object", "-w", "a.log"],
      cwd: dir,
    }).trim();

    execFileSync("git", ["update-index", "--index-info"], {
      cwd: dir,
      env: ENV,
      input: `100644 ${sha} 2\ta.log\n100644 ${sha} 3\ta.log\n`,
      killSignal: "SIGKILL",
      timeout: PROCESS_TIMEOUT_MS,
    });

    // When - it's judged

    // Then - the file is there once
    expect(judge({ dir })["*.log"]?.tracked).toEqual(["a.log"]);
  });

  test("is named on its own when its folder holds one kept on purpose", () => {
    // Given - a build folder with one file let back in
    const dir = makeTracked({
      ".gitignore": "dist/*\n!dist/keep.js\n",
      "dist/a.js": "",
      "dist/keep.js": "",
      "package.json": '{ "devDependencies": { "vite": "1" } }',
    });

    // When - it's judged

    // Then - the step leaves that one tracked
    expect(judge({ dir })["dist/"]?.next).toEqual([
      "git rm -r --cached -- dist/a.js",
    ]);
  });

  test("leaves the index with the steps pasted, and stays on disk", () => {
    // Given - tracked files whose names the shell would split
    const files = [
      "[a]/.DS_Store",
      `a b/.DS_Store`,
      `it's/.DS_Store`,
      ".DS_Store",
    ];

    const dir = makeTracked(
      Object.fromEntries(files.map((file) => [file, "x"]))
    );

    // When - the printed command is run
    const [command = ""] = judge({ dir })[".DS_Store"]?.next ?? [];

    git({
      args: ["-c", `alias.paste=!${command}`, "paste"],
      cwd: dir,
    });

    // Then - the rule is in place, and each file is still there
    expect(judge({ dir })[".DS_Store"]?.state).toBe("in-place");

    expect(
      files.map((file) => readFileSync(path.join(dir, file), "utf8"))
    ).toEqual(files.map(() => "x"));
  });

  test("is found from the repo's own index, whatever a hook sets", () => {
    // Given - a repo, and the variables of a hook in another one
    const dir = makeTracked({ ".vscode/settings.json": "{}" });
    const other = makeRepo({});

    const env = {
      ...ENV,
      GIT_DIR: path.join(other, ".git"),
      GIT_INDEX_FILE: path.join(other, "index"),
    };

    // When - it's judged in that environment

    // Then - the file is found
    expect(judge({ dir, env })[".vscode/settings.json"]?.tracked).toEqual([
      ".vscode/settings.json",
    ]);
  });
});

describe("a repo git can't answer about", () => {
  afterEach(() => {
    removeRepos();
    vi.restoreAllMocks();
  });

  test("fails when git is missing or refuses", () => {
    // Given - a folder with no git, and a repo whose .git is broken
    const bin = mkdtempSync(path.join(tmpdir(), "jj-kit-doctor-bin-"));
    const dir = makeRepo({ "package.json": "{}" });

    // When - each is judged
    const missing = readIgnores({
      env: { PATH: bin },
      repo: loadRepo(dir),
    });

    rmSync(path.join(dir, ".git/HEAD"));

    const refused = readIgnores({ env: ENV, repo: loadRepo(dir) });

    rmSync(bin, { recursive: true });

    // Then - both say why, and count as failures
    expect([missing, refused]).toEqual([
      {
        isFailure: true,
        unknown: expect.stringContaining("git didn't run") as string,
      },
      {
        isFailure: true,
        unknown: expect.stringContaining(
          "git couldn't answer (fatal: not a git repository"
        ) as string,
      },
    ]);

    expect(
      reportOn({ files: { "package.json": "{}" }, ignores: missing })
    ).toMatchObject({
      failures: expect.arrayContaining([
        expect.stringMatching(
          /^the ignore rules can't be checked: git didn't run/u
        ),
      ]) as string[],
      ignoresKnown: false,
    });
  });

  test("fails when there's no temporary folder to ask from", () => {
    // Given - a machine whose temporary folder is gone
    const repo = loadRepo(makeRepo({}));

    vi.stubEnv("TMPDIR", path.join(repo.dir, "gone"));

    // When - the rules are read
    const result = readIgnores({ env: ENV, repo });

    vi.unstubAllEnvs();

    // Then - it says why, and counts as a failure
    expect(result).toEqual({
      isFailure: true,
      unknown: expect.stringContaining(
        "a temporary folder can't be made"
      ) as string,
    });
  });

  test("passes when it isn't a git repo, whatever it skips", () => {
    // Given - a workspace with no .git, which skips a rule
    const dir = makeRepo({
      "package.json": JSON.stringify({
        "jj-kit": { skip: { ".DS_Store": "why" } },
      }),
    });

    renameSync(path.join(dir, ".git"), path.join(dir, "was-git"));

    // When - it's judged
    const ignores = readIgnores({ env: ENV, repo: loadRepo(dir) });

    const report = reportOn({
      files: {
        "package.json": JSON.stringify({
          "jj-kit": { skip: { ".DS_Store": "why" } },
        }),
      },
      ignores,
    });

    // Then - no rule fails, and a note says why
    expect(report.failures.join("\n")).not.toMatch(/ignore|DS_Store/u);

    expect(report.notes).toContain(
      "The ignore rules are unknown: this isn't a git repo."
    );

    expect(report.ignores.map(({ state }) => state)).toEqual(
      IGNORE_RULES.map(() => "unknown")
    );
  });

  test("lets a bug through", () => {
    // Given - a runner that throws what isn't an answer
    vi.spyOn(runner, "runGit").mockImplementation(() => {
      throw new TypeError("a bug");
    });

    const repo = loadRepo(makeRepo({}));

    // When - the rules are read

    // Then - the error isn't taken for git's
    expect(() => readIgnores({ env: ENV, repo })).toThrow(TypeError);
  });
});

describe("the skip list", () => {
  afterEach(removeRepos);

  test.each([
    {
      description: "leaves out a rule with a reason",
      failures: [],
      ignore: "",
      skip: { "*.log": " sample\n logs " },
      state: "skipped",
    },
    {
      description: "fails a skip with no reason",
      failures: [
        `${LIST} gives *.log no reason; say why the repo leaves it out`,
      ],
      ignore: "",
      skip: { "*.log": "" },
      state: "to-fix",
    },
    {
      description: "fails a skip of a rule in place",
      failures: [
        `${LIST} lists *.log, which the repo already ignores; remove the skip`,
      ],
      ignore: FULL_IGNORE,
      skip: { "*.log": "why" },
      state: "in-place",
    },
    {
      description: "fails a skip of a rule that doesn't apply",
      failures: [
        `${LIST} lists dist/, which is already not applicable (no build tool ` +
          `that writes dist by default); remove the skip`,
      ],
      ignore: FULL_IGNORE,
      skip: { "dist/": "why" },
      state: "in-place",
    },
    {
      description: "suggests the slash a folder's rule ends in",
      failures: [
        `${LIST} lists "dist", which isn't a piece, ignore rule, gate ` +
          `or hook this version knows; did you mean "dist/"?`,
      ],
      ignore: FULL_IGNORE,
      skip: { dist: "why" },
      state: "in-place",
    },
  ])("$description", ({ failures, ignore, skip, state }) => {
    // Given - a repo with that .gitignore and skip list
    const files = {
      ".gitignore": ignore,
      "package.json": JSON.stringify({ "jj-kit": { skip } }),
    };

    const ignores = readIgnores({
      env: ENV,
      repo: loadRepo(makeRepo(files)),
    });

    // When - it's judged
    const report = reportOn({ files, ignores });

    // Then - the list's failures and the rule's state are as described
    expect(
      report.failures.filter((failure) => failure.startsWith(LIST))
    ).toEqual(failures);

    expect(report.ignores.find(({ name }) => name === "*.log")).toMatchObject({
      state,
      ...(state === "skipped" ? { next: [], reason: "sample logs" } : {}),
    });
  });
});
