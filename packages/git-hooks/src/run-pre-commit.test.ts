import { execFileSync } from "node:child_process";
import { symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  type MockInstance,
  test,
  vi,
} from "vitest";

import { createRepo, type Repo } from "../test/repo.ts";
import { runPreCommit } from "./run-pre-commit.ts";

/** A file that Prettier reformats and `prefer-const` fixes. */
const MESSY = "let  x = 1\nconsole.log(x)\n";

/** {@link MESSY} after both tools. */
const CLEAN = "const x = 1;\nconsole.log(x);\n";

/** A `const` on one line past 80 columns, which Prettier wraps. */
const LONG = `const b = ["${"b".repeat(40)}", "${"c".repeat(40)}"];\n`;

/** {@link LONG} as Prettier wraps it. */
const LONG_WRAPPED = `const b = [\n  "${"b".repeat(40)}",\n  "${"c".repeat(40)}",\n];\n`;

/** The names git, ESLint and Prettier could each misread. */
const ODD_NAMES: readonly string[] = [
  "\tab.js",
  "\new.js",
  '"quote.js',
  "!bang.js",
  ":0:x.js",
  "[id].js",
  "-dash.js",
  "a*b.js",
  "a\uFFFD.js",
  "back\\slash.js",
  "café.js",
  "sp ace.js",
  "{a,b}.js",
];

let repo: Repo;
let stderr: MockInstance<typeof process.stderr.write>;

/** Restores the spies and removes the repo. */
function closeRepo(): void {
  vi.restoreAllMocks();
  repo.remove();
}

/**
 * Collects what the hook logged.
 *
 * @returns each line it wrote to stderr.
 */
function logged(): string[] {
  return stderr.mock.calls.map(([chunk]) => String(chunk).trimEnd());
}

/** Creates a repo, and catches what the hook writes to stderr. */
function openRepo(): void {
  repo = createRepo();
  stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
}

/**
 * Runs the hook in the scratch repo.
 *
 * @param argv - the command's arguments.
 * @returns its exit code.
 */
function preCommit(...argv: string[]): number {
  return runPreCommit({ argv, cwd: repo.root, env: repo.env });
}

/**
 * Commits `text` as `filePath`, then stages a messy copy and leaves an
 * unstaged change after it, so the file is partially staged.
 */
function stagePartially({
  filePath,
  staged,
}: {
  /** The file's path. */
  filePath: string;

  /** The text to stage. */
  staged: string;
}): void {
  repo.write({ filePath, text: "" });
  repo.git("add", "--", filePath);
  repo.git("commit", "--quiet", "--message=base");
  repo.write({ filePath, text: staged });
  repo.git("add", "--", filePath);
  repo.write({ filePath, text: `${staged}// unstaged\n` });
}

/**
 * Commits an ESLint config that pads a `const` spanning several lines and
 * gives every arrow function braces, so ESLint has more to fix once Prettier
 * has wrapped a line, and that logs each ESLint run to `runs.log`.
 *
 * @param secondRun - what the config does when it loads for a second run.
 */
function writePaddingConfig(secondRun = ""): void {
  repo.write({
    filePath: "eslint.config.mjs",
    text: `import { appendFileSync, readFileSync } from "node:fs";
appendFileSync("runs.log", "x");
if (readFileSync("runs.log", "utf8") === "xx") { ${secondRun} }
export default [
  {
    files: ["**/*.js"],
    rules: {
      "arrow-body-style": ["error", "always"],
      "max-lines": ["error", { max: 12 }],
      "no-alert": "warn",
      "no-debugger": "error",
      "padding-line-between-statements": [
        "error",
        { blankLine: "always", next: "*", prev: "multiline-const" },
        { blankLine: "always", next: "multiline-const", prev: "*" },
      ],
    },
  },
  { ignores: ["ignored/**"] },
];
`,
  });

  repo.git("add", "eslint.config.mjs");
  repo.git("commit", "--quiet", "--message=config");
}

/**
 * Commits a Prettier plugin whose parser kills Prettier for a `.kill` file,
 * deletes `a.js` for a `.del` file and takes the index lock for a `.lock`
 * file, to stand for a crash, a file removed mid-run and a git call that
 * fails after the tools ran.
 */
function writeTestPlugin(): void {
  repo.write({
    filePath: "plugin.mjs",
    text: `import { unlinkSync, writeFileSync } from "node:fs";
const actions = {
  del: () => unlinkSync("a.js"),
  kill: () => process.kill(process.pid, "SIGKILL"),
  lock: () => writeFileSync(".git/index.lock", ""),
};
const parser = (kind) => ({ astFormat: "x", locEnd: () => 0, locStart: () => 0, parse: () => { actions[kind](); return { type: "root" }; } });
export const languages = Object.keys(actions).map((kind) => ({ extensions: ["." + kind], name: kind, parsers: [kind] }));
export const parsers = Object.fromEntries(Object.keys(actions).map((kind) => [kind, parser(kind)]));
export const printers = { x: { print: () => "" } };
`,
  });

  repo.write({
    filePath: "prettier.config.mjs",
    text: 'export default { plugins: ["./plugin.mjs"] };\n',
  });

  repo.git("add", "plugin.mjs", "prettier.config.mjs");
  repo.git("commit", "--quiet", "--message=plugin");
}

describe("runPreCommit", () => {
  beforeEach(openRepo);
  afterEach(closeRepo);

  test("passes with nothing staged", () => {
    // Given - a clean repo

    // When - the hook runs
    const status = preCommit();

    // Then - it passes, quietly
    expect({ logged: logged(), status }).toEqual({ logged: [], status: 0 });
  });

  test("fixes and re-stages a fully staged file", () => {
    // Given - a messy file, staged whole
    repo.write({ filePath: "a.js", text: MESSY });
    repo.git("add", "a.js");

    // When - the hook runs
    const status = preCommit();

    // Then - the fix is on disk and staged
    expect({
      disk: repo.read("a.js"),
      staged: repo.staged("a.js"),
      status,
    }).toEqual({ disk: CLEAN, staged: CLEAN, status: 0 });
  });

  test("leaves an unstaged file out of the commit", () => {
    // Given - one clean file staged, and a tracked file changed but unstaged
    repo.write({ filePath: "other.js", text: CLEAN });
    repo.git("add", "other.js");
    repo.git("commit", "--quiet", "--message=other");
    repo.write({ filePath: "other.js", text: MESSY });
    repo.write({ filePath: "a.js", text: CLEAN });
    repo.git("add", "a.js");

    // When - the hook runs
    const status = preCommit();

    // Then - the unstaged file is neither fixed nor staged
    expect({
      disk: repo.read("other.js"),
      staged: repo.staged("other.js"),
      status,
    }).toEqual({ disk: MESSY, staged: CLEAN, status: 0 });
  });

  test("fixes only the staged copy of a partially staged file", () => {
    // Given - a messy staged copy with an unstaged line after it
    stagePartially({ filePath: "a.js", staged: MESSY });

    // When - the hook runs
    const status = preCommit();

    // Then - the index holds the fix, and the disk keeps the unstaged work
    expect({
      disk: repo.read("a.js"),
      logged: logged(),
      staged: repo.staged("a.js"),
      status,
    }).toEqual({
      disk: `${MESSY}// unstaged\n`,
      logged: [
        "jj-kit-pre-commit: fixed the staged copy of a.js; its unstaged changes are left as they were, unfixed",
      ],
      staged: CLEAN,
      status: 0,
    });
  });

  test("fails on a lint error only the unstaged changes fix", () => {
    // Given - a staged `debugger`, removed on disk only
    repo.write({ filePath: "a.js", text: "" });
    repo.git("add", "a.js");
    repo.git("commit", "--quiet", "--message=base");
    repo.write({ filePath: "a.js", text: "debugger;\n" });
    repo.git("add", "a.js");
    repo.write({ filePath: "a.js", text: "" });

    // When - the hook runs
    const status = preCommit();

    // Then - the staged copy's error stops the commit
    expect({ logged: logged(), status }).toEqual({
      logged: [
        "jj-kit-pre-commit: a.js:1:1 error Unexpected 'debugger' statement. (no-debugger)",
      ],
      status: 1,
    });
  });

  test("reports a staged copy's warnings and still passes", () => {
    // Given - a staged copy with an `alert` call, which only warns
    stagePartially({ filePath: "a.js", staged: "alert(1);\n" });

    // When - the hook runs
    const status = preCommit();

    // Then - the warning is shown, and the commit goes ahead
    expect({ logged: logged(), status }).toEqual({
      logged: [
        "jj-kit-pre-commit: a.js:1:1 warning Unexpected alert. (no-alert)",
      ],
      status: 0,
    });
  });

  test("reports a staged copy's parsing error, which has no rule", () => {
    // Given - a staged copy ESLint can't parse
    stagePartially({ filePath: "a.js", staged: "let = ;\n" });

    // When - the hook runs
    const status = preCommit();

    // Then - the error is shown without a rule, and the commit stops
    expect({ logged: logged(), status }).toEqual({
      logged: [
        "jj-kit-pre-commit: a.js:1:1 error Parsing error: The keyword 'let' is reserved",
      ],
      status: 1,
    });
  });

  test.each(ODD_NAMES.map((name) => ({ description: name, name })))(
    "fixes a fully staged $description",
    ({ name }) => {
      // Given - a messy file with a name a tool could misread, staged whole
      repo.write({ filePath: name, text: MESSY });
      repo.git("add", "--", name);

      // When - the hook runs
      const status = preCommit();

      // Then - its fix is staged
      expect({ staged: repo.staged(name), status }).toEqual({
        staged: CLEAN,
        status: 0,
      });
    }
  );

  test.each(ODD_NAMES.map((name) => ({ description: name, name })))(
    "fixes a partially staged $description",
    ({ name }) => {
      // Given - a messy staged copy of an oddly named file
      stagePartially({ filePath: name, staged: MESSY });

      // When - the hook runs
      const status = preCommit();

      // Then - its staged copy is fixed
      expect({ staged: repo.staged(name), status }).toEqual({
        staged: CLEAN,
        status: 0,
      });
    }
  );

  test("keeps a partially staged file's executable bit", () => {
    // Given - an executable file, partially staged
    repo.write({ filePath: "run.js", isExecutable: true, text: "" });
    repo.git("add", "run.js");
    repo.git("commit", "--quiet", "--message=base");
    repo.write({ filePath: "run.js", isExecutable: true, text: MESSY });
    repo.git("add", "run.js");

    repo.write({
      filePath: "run.js",
      isExecutable: true,
      text: `${MESSY}// unstaged\n`,
    });

    // When - the hook runs
    const status = preCommit();

    // Then - the fixed copy keeps its mode
    expect({ mode: repo.stagedMode("run.js"), status }).toEqual({
      mode: "100755",
      status: 0,
    });
  });

  test("fixes the staged copy of a skip-worktree file", () => {
    // Given - a messy staged copy, then skip-worktree and a change on disk
    repo.write({ filePath: "a.js", text: MESSY });
    repo.git("add", "a.js");
    repo.git("update-index", "--skip-worktree", "a.js");
    repo.write({ filePath: "a.js", text: "// on disk\n" });

    // When - the hook runs
    const status = preCommit();

    // Then - the index is fixed and keeps its bit, and the disk copy is
    // untouched
    expect({
      disk: repo.read("a.js"),
      staged: repo.staged("a.js"),
      status,
      tag: repo.git("ls-files", "-v", "a.js"),
    }).toEqual({
      disk: "// on disk\n",
      staged: CLEAN,
      status: 0,
      tag: "S a.js\n",
    });
  });

  test("keeps both bits of a file that has both", () => {
    // Given - a messy staged copy with both bits, and a change on disk
    repo.write({ filePath: "a.js", text: MESSY });
    repo.git("add", "a.js");
    repo.git("update-index", "--skip-worktree", "a.js");
    repo.git("update-index", "--assume-unchanged", "a.js");
    repo.write({ filePath: "a.js", text: "// on disk\n" });

    // When - the hook runs
    const status = preCommit();

    // Then - both bits are still set, which `ls-files -v` shows as `s`
    expect({ status, tag: repo.git("ls-files", "-v", "a.js") }).toEqual({
      status: 0,
      tag: "s a.js\n",
    });
  });

  test("keeps an assume-unchanged file's bit", () => {
    // Given - a messy staged copy, then assume-unchanged and a change on disk
    repo.write({ filePath: "a.js", text: MESSY });
    repo.git("add", "a.js");
    repo.git("update-index", "--assume-unchanged", "a.js");
    repo.write({ filePath: "a.js", text: "// on disk\n" });

    // When - the hook runs
    const status = preCommit();

    // Then - the index is fixed, and the bit is still set
    expect({
      staged: repo.staged("a.js"),
      status,
      tag: repo.git("ls-files", "-v", "a.js"),
    }).toEqual({ staged: CLEAN, status: 0, tag: "h a.js\n" });
  });

  test("checks a staged file that's gone from disk with Prettier alone", () => {
    // Given - a staged file, then deleted
    repo.write({ filePath: "a.js", text: MESSY });
    repo.git("add", "a.js");
    unlinkSync(path.join(repo.root, "a.js"));

    // When - the hook runs
    const status = preCommit();

    // Then - Prettier formats its staged copy, and ESLint is skipped
    expect({
      logged: logged(),
      staged: repo.staged("a.js"),
      status,
    }).toEqual({
      logged: [
        "jj-kit-pre-commit: checked a.js with Prettier alone, since it has no copy on disk for ESLint",
        "jj-kit-pre-commit: fixed the staged copy of a.js; its unstaged changes are left as they were, unfixed",
      ],
      staged: "let x = 1;\nconsole.log(x);\n",
      status: 0,
    });
  });

  test("skips a staged file whose name isn't valid UTF-8", () => {
    // Given - a staged entry named with the Latin-1 byte 0xE9, which only the
    // index can hold here, since macOS refuses such a name on disk
    const sha = repo.git("hash-object", "-w", ".gitignore").trim();

    execFileSync("git", ["update-index", "-z", "--index-info"], {
      cwd: repo.root,
      env: repo.env,
      input: Buffer.concat([
        Buffer.from(`100644 ${sha}\tcaf`),
        Buffer.from([0xe9, 0x2e, 0x6a, 0x73, 0]),
      ]),
      stdio: ["pipe", "pipe", "pipe"],
    });

    // When - the hook runs
    const status = preCommit();

    // Then - it passes, naming the file with U+FFFD for the bad byte
    expect({ logged: logged(), status }).toEqual({
      logged: [
        "jj-kit-pre-commit: skipped caf\uFFFD.js, whose name isn't valid UTF-8, so it's committed unchecked",
      ],
      status: 0,
    });
  });

  test("reports a partially staged file's errors at its own line numbers", () => {
    // Given - a staged copy where a fix removes two lines above a
    // `debugger`, partially staged
    stagePartially({
      filePath: "a.js",
      staged: "const f = () => {\n  return 1;\n};\nf();\ndebugger;\n",
    });

    // When - the hook runs
    const status = preCommit();

    // Then - each error points at its line in the staged copy, so the
    // `debugger` is on line 5, not line 3 of the fixed text
    expect({ logged: logged(), status }).toEqual({
      logged: [
        "jj-kit-pre-commit: a.js:1:17 error Unexpected block statement surrounding arrow body; move the returned value immediately after the `=>`. (arrow-body-style)",
        "jj-kit-pre-commit: a.js:5:1 error Unexpected 'debugger' statement. (no-debugger)",
      ],
      status: 1,
    });
  });

  test("shows a fully staged file's warnings in the hook's format", () => {
    // Given - a clean file with an `alert`, which only warns, staged whole
    repo.write({ filePath: "a.js", text: "alert(1);\n" });
    repo.git("add", "a.js");

    // When - the hook runs
    const status = preCommit();

    // Then - the warning is shown, and the commit goes ahead
    expect({ logged: logged(), status }).toEqual({
      logged: [
        "jj-kit-pre-commit: a.js:1:1 warning Unexpected alert. (no-alert)",
      ],
      status: 0,
    });
  });

  test("puts the disk and the index back when git fails after the tools ran", () => {
    // Given - a messy file staged whole, and a file whose Prettier plugin
    // takes the index lock, so the re-stage fails
    writeTestPlugin();
    repo.write({ filePath: "a.js", text: MESSY });
    repo.write({ filePath: "z.lock", text: "x" });
    repo.git("add", "a.js", "z.lock");

    // When - the hook runs, then the lock is released
    const status = preCommit();
    unlinkSync(path.join(repo.root, ".git", "index.lock"));

    // Then - it fails, with a.js as it was on disk and in the index
    expect({
      disk: repo.read("a.js"),
      logged: logged(),
      staged: repo.staged("a.js"),
      status,
    }).toEqual({
      disk: MESSY,
      logged: [
        "jj-kit-pre-commit: couldn't put back the index: git update-index -z --index-info exited with 128",
        "jj-kit-pre-commit: git add -- a.js z.lock exited with 128",
      ],
      staged: MESSY,
      status: 1,
    });
  });

  test("reads ESLint's results past what a config prints to stdout", () => {
    // Given - an ESLint config that prints a line, and a clean file staged
    // whole and one partially
    repo.write({
      filePath: "eslint.config.mjs",
      text: 'console.log("a banner");\nexport default [];\n',
    });

    repo.git("add", "eslint.config.mjs");
    repo.git("commit", "--quiet", "--message=banner");
    stagePartially({ filePath: "b.js", staged: CLEAN });
    repo.write({ filePath: "a.js", text: CLEAN });
    repo.git("add", "a.js");

    // When - the hook runs
    const status = preCommit();

    // Then - it passes
    expect(status).toBe(0);
  });

  test("keeps a leading byte order mark in a file's name", () => {
    // Given - a messy file whose name opens with U+FEFF, staged whole
    repo.write({ filePath: "\uFEFFa.js", text: MESSY });
    repo.git("add", "\uFEFFa.js");

    // When - the hook runs
    const status = preCommit();

    // Then - that file is fixed, and no `a.js` entry appears
    expect({
      entries: repo.git("ls-files", "-z").split("\0").filter(Boolean),
      staged: repo.staged("\uFEFFa.js"),
      status,
    }).toEqual({
      entries: [
        ".gitignore",
        ".prettierignore",
        "eslint.config.mjs",
        "\uFEFFa.js",
      ],
      staged: CLEAN,
      status: 0,
    });
  });

  test("reports both a partial and an off-disk failure", () => {
    // Given - a partially staged `debugger`, and a deleted file Prettier
    // can't parse
    stagePartially({ filePath: "p.js", staged: "debugger;\n" });
    repo.write({ filePath: "d.js", text: "let = ;\n" });
    repo.git("add", "d.js");
    unlinkSync(path.join(repo.root, "d.js"));

    // When - the hook runs
    const status = preCommit();

    // Then - it fails, having checked the off-disk file too
    expect({ logged: logged(), status }).toEqual({
      logged: [
        "jj-kit-pre-commit: p.js:1:1 error Unexpected 'debugger' statement. (no-debugger)",
        "jj-kit-pre-commit: checked d.js with Prettier alone, since it has no copy on disk for ESLint",
      ],
      status: 1,
    });
  });

  test("shows other files' warnings when ESLint fails", () => {
    // Given - one file with an error and one with a warning, staged whole
    repo.write({ filePath: "a.js", text: "debugger;\n" });
    repo.write({ filePath: "b.js", text: "alert(1);\n" });
    repo.git("add", "a.js", "b.js");

    // When - the hook runs
    const status = preCommit();

    // Then - both are shown
    expect({ logged: logged(), status }).toEqual({
      logged: [
        "jj-kit-pre-commit: a.js:1:1 error Unexpected 'debugger' statement. (no-debugger)",
        "jj-kit-pre-commit: b.js:1:1 warning Unexpected alert. (no-alert)",
      ],
      status: 1,
    });
  });

  test("re-stages a fixed file outside a sparse checkout's cone", () => {
    // Given - a cone of `in/`, and a messy file outside it staged with
    // `--sparse`, which leaves it fully staged
    repo.write({ filePath: "in/i.js", text: CLEAN });
    repo.write({ filePath: "out/o.js", text: CLEAN });
    repo.git("add", ".");
    repo.git("commit", "--quiet", "--message=cone");
    repo.git("sparse-checkout", "set", "--cone", "in");
    repo.write({ filePath: "out/o.js", text: MESSY });
    repo.git("add", "--sparse", "out/o.js");

    // When - the hook runs
    const status = preCommit();

    // Then - the fix is staged
    expect({ staged: repo.staged("out/o.js"), status }).toEqual({
      staged: CLEAN,
      status: 0,
    });
  });

  test("fails when Prettier can't parse a file with no disk copy", () => {
    // Given - a staged file Prettier can't parse, then deleted
    repo.write({ filePath: "a.js", text: "let = ;\n" });
    repo.git("add", "a.js");
    unlinkSync(path.join(repo.root, "a.js"));

    // When - the hook runs
    const status = preCommit();

    // Then - the commit stops
    expect(status).toBe(1);
  });

  test("names no ESLint skip for an off-disk file under --no-eslint", () => {
    // Given - a staged file, then deleted
    repo.write({ filePath: "a.js", text: MESSY });
    repo.git("add", "a.js");
    unlinkSync(path.join(repo.root, "a.js"));

    // When - the hook runs without ESLint
    const status = preCommit("--no-eslint");

    // Then - only the fix is reported
    expect({ logged: logged(), status }).toEqual({
      logged: [
        "jj-kit-pre-commit: fixed the staged copy of a.js; its unstaged changes are left as they were, unfixed",
      ],
      status: 0,
    });
  });

  test("fixes a file on disk too under core.ignoreStat", () => {
    // Given - core.ignoreStat, which gives every added file the
    // assume-unchanged bit, and a messy file staged whole
    repo.git("config", "core.ignoreStat", "true");
    repo.write({ filePath: "a.js", text: MESSY });
    repo.git("add", "a.js");

    // When - the hook runs
    const status = preCommit();

    // Then - the disk and the index both hold the fix, and the bit stays
    expect({
      disk: repo.read("a.js"),
      logged: logged(),
      staged: repo.staged("a.js"),
      status,
      tag: repo.git("ls-files", "-v", "a.js"),
    }).toEqual({
      disk: CLEAN,
      logged: [],
      staged: CLEAN,
      status: 0,
      tag: "h a.js\n",
    });
  });

  test("leaves a staged symlink's target alone", () => {
    // Given - a committed messy file, and a new symlink to it staged
    repo.write({ filePath: "target.js", text: MESSY });
    repo.git("add", "target.js");
    repo.git("commit", "--quiet", "--message=target");
    symlinkSync("target.js", path.join(repo.root, "link.js"));
    repo.git("add", "link.js");

    // When - the hook runs
    const status = preCommit();

    // Then - neither the link nor its target is touched
    expect({ disk: repo.read("target.js"), status }).toEqual({
      disk: MESSY,
      status: 0,
    });
  });

  test("leaves an ignored or unknown partially staged file as it was", () => {
    // Given - a partially staged file each tool ignores, and one Prettier
    // has no parser for
    stagePartially({ filePath: "ignored/a.js", staged: MESSY });
    stagePartially({ filePath: "notes.unknown", staged: "  some text\n" });

    // When - the hook runs
    const status = preCommit();

    // Then - both staged copies are unchanged, neither one emptied
    expect({
      ignored: repo.staged("ignored/a.js"),
      status,
      unknown: repo.staged("notes.unknown"),
    }).toEqual({ ignored: MESSY, status: 0, unknown: "  some text\n" });
  });

  test("fixes a symlink replaced by a regular file", () => {
    // Given - a committed symlink, replaced by a messy regular file
    repo.write({ filePath: "target.js", text: CLEAN });
    symlinkSync("target.js", path.join(repo.root, "link.js"));
    repo.git("add", ".");
    repo.git("commit", "--quiet", "--message=link");
    unlinkSync(path.join(repo.root, "link.js"));
    repo.write({ filePath: "link.js", text: MESSY });
    repo.git("add", "link.js");

    // When - the hook runs
    const status = preCommit();

    // Then - the new file is fixed
    expect({ staged: repo.staged("link.js"), status }).toEqual({
      staged: CLEAN,
      status: 0,
    });
  });

  test("passes a commit of only files both tools skip", () => {
    // Given - an ignored file, an unknown type and a file under a
    // `node_modules` folder, all staged whole
    repo.write({ filePath: "ignored/a.js", text: MESSY });
    repo.write({ filePath: "notes.unknown", text: "  some text\n" });
    repo.write({ filePath: "fixtures/node_modules/p/a.js", text: MESSY });
    repo.git("add", "--force", "ignored", "notes.unknown", "fixtures");

    // When - the hook runs
    const status = preCommit();

    // Then - it passes, leaving them as they were
    expect({ ignored: repo.read("ignored/a.js"), status }).toEqual({
      ignored: MESSY,
      status: 0,
    });
  });

  test("doesn't report a line-ending change the clean filter undoes", () => {
    // Given - a clean file checked out with CRLF endings, partially staged
    repo.write({ filePath: ".gitattributes", text: "*.js text eol=crlf\n" });
    repo.git("add", ".gitattributes");

    stagePartially({
      filePath: "a.js",
      staged: CLEAN.replaceAll("\n", "\r\n"),
    });

    // When - the hook runs
    const status = preCommit();

    // Then - nothing is reported, and the staged copy is unchanged
    expect({ logged: logged(), staged: repo.staged("a.js"), status }).toEqual({
      logged: [],
      staged: CLEAN,
      status: 0,
    });
  });

  test("leaves the fully staged files alone when a partial one fails", () => {
    // Given - a messy file staged whole, and a `debugger` partially staged
    stagePartially({ filePath: "b.js", staged: "debugger;\n" });
    repo.write({ filePath: "a.js", text: MESSY });
    repo.git("add", "a.js");

    // When - the hook runs
    const status = preCommit();

    // Then - it fails before touching the fully staged file on disk
    expect({ disk: repo.read("a.js"), status }).toEqual({
      disk: MESSY,
      status: 1,
    });
  });

  test("fails on a lint error in a fully staged file", () => {
    // Given - a staged `debugger`
    repo.write({ filePath: "a.js", text: "debugger;\n" });
    repo.git("add", "a.js");

    // When - the hook runs
    const status = preCommit();

    // Then - the commit stops
    expect(status).toBe(1);
  });

  test.each([
    { description: "a fully staged file", isPartial: false },
    { description: "a partially staged file", isPartial: true },
  ])(
    "fails when ESLint can't load its config, for $description",
    ({ isPartial }) => {
      // Given - a broken config, and one file staged
      if (isPartial) {
        stagePartially({ filePath: "a.js", staged: CLEAN });
      } else {
        repo.write({ filePath: "a.js", text: CLEAN });
        repo.git("add", "a.js");
      }

      writeFileSync(path.join(repo.root, "eslint.config.mjs"), "export {");

      // When - the hook runs
      const status = preCommit();

      // Then - the commit stops
      expect(status).toBe(1);
    }
  );

  test("restores the fully staged files when the disk pass fails", () => {
    // Given - two files staged whole: one with a fixable `let` and an
    // unfixable `debugger`, and one with only the `let`
    repo.write({ filePath: "a.js", text: `debugger;\n${MESSY}` });
    repo.write({ filePath: "b.js", text: MESSY });
    repo.git("add", "a.js", "b.js");

    // When - the hook runs
    const status = preCommit();

    // Then - it fails, with both files back as they were on disk and in the
    // index, so ESLint's second, unfixing run reports real line numbers
    expect({
      disk: [repo.read("a.js"), repo.read("b.js")],
      staged: [repo.staged("a.js"), repo.staged("b.js")],
      status,
    }).toEqual({
      disk: [`debugger;\n${MESSY}`, MESSY],
      staged: [`debugger;\n${MESSY}`, MESSY],
      status: 1,
    });
  });

  test("restores a file's exact bytes, CRLF included, when a tool crashes", () => {
    // Given - CRLF on disk under `text=auto`, which the index holds as LF,
    // and a file whose Prettier plugin kills Prettier
    writeTestPlugin();
    repo.write({ filePath: ".gitattributes", text: "* text=auto\n" });
    repo.git("add", ".gitattributes");
    const crlf = MESSY.replaceAll("\n", "\r\n");
    repo.write({ filePath: "a.js", text: crlf });
    repo.write({ filePath: "z.kill", text: "x" });
    repo.git("add", "a.js", "z.kill");

    // When - the hook runs
    const status = preCommit();

    // Then - it fails, and a.js has its CRLF endings back
    expect({ disk: repo.read("a.js"), status }).toEqual({
      disk: crlf,
      status: 1,
    });
  });

  test("restores the fully staged files when a tool crashes", () => {
    // Given - a messy file staged whole, and a file whose Prettier plugin
    // kills Prettier
    writeTestPlugin();
    repo.write({ filePath: "a.js", text: MESSY });
    repo.write({ filePath: "z.kill", text: "x" });
    repo.git("add", "a.js", "z.kill");

    // When - the hook runs
    const status = preCommit();

    // Then - it fails, and the file ESLint fixed is restored from the index
    expect({
      disk: repo.read("a.js"),
      logged: logged().map((line) => line.replace(/ by .*/u, "")),
      status,
    }).toEqual({
      disk: MESSY,
      logged: [`jj-kit-pre-commit: ${process.execPath} was stopped`],
      status: 1,
    });
  });

  test("leaves a file that vanishes during the run staged as it was", () => {
    // Given - a clean file staged whole, and a file whose Prettier plugin
    // deletes it mid-run
    writeTestPlugin();
    repo.write({ filePath: "a.js", text: CLEAN });
    repo.write({ filePath: "z.del", text: "x" });
    repo.git("add", "a.js", "z.del");

    // When - the hook runs
    const status = preCommit();

    // Then - its staged copy is kept, not its removal
    expect({
      logged: logged(),
      staged: repo.staged("a.js"),
      status,
    }).toEqual({
      logged: [
        "jj-kit-pre-commit: a.js vanished from disk during the run, so it's left staged as it was",
      ],
      staged: CLEAN,
      status: 0,
    });
  });

  test("checks a flagged file with no disk copy with Prettier alone", () => {
    // Given - a messy staged copy with skip-worktree, gone from disk as in a
    // sparse checkout, with a `debugger` ESLint would reject
    repo.write({ filePath: "a.js", text: `debugger\n${MESSY}` });
    repo.git("add", "a.js");
    repo.git("update-index", "--skip-worktree", "a.js");
    unlinkSync(path.join(repo.root, "a.js"));

    // When - the hook runs
    const status = preCommit();

    // Then - Prettier formats its staged copy, and ESLint is skipped
    expect({
      logged: logged(),
      staged: repo.staged("a.js"),
      status,
    }).toEqual({
      logged: [
        "jj-kit-pre-commit: checked a.js with Prettier alone, since it has no copy on disk for ESLint",
        "jj-kit-pre-commit: fixed the staged copy of a.js; its unstaged changes are left as they were, unfixed",
      ],
      staged: "debugger;\nlet x = 1;\nconsole.log(x);\n",
      status: 0,
    });
  });

  test("fails when Prettier can't parse a file", () => {
    // Given - a staged file with a syntax error, with ESLint off
    repo.write({ filePath: "a.js", text: "let = ;\n" });
    repo.git("add", "a.js");

    // When - the hook runs without ESLint, on the file staged whole and
    // then partially
    const fullStatus = preCommit("--no-eslint");
    repo.write({ filePath: "a.js", text: "let = ;\n// unstaged\n" });
    const partialStatus = preCommit("--no-eslint");

    // Then - both stop the commit
    expect({ fullStatus, partialStatus }).toEqual({
      fullStatus: 1,
      partialStatus: 1,
    });
  });

  test("skips ESLint with --no-eslint", () => {
    // Given - a staged `debugger`, which ESLint would reject
    repo.write({ filePath: "a.js", text: "debugger\n" });
    repo.git("add", "a.js");

    // When - the hook runs without ESLint
    const status = preCommit("--no-eslint");

    // Then - Prettier alone formats it
    expect({ staged: repo.staged("a.js"), status }).toEqual({
      staged: "debugger;\n",
      status: 0,
    });
  });

  test.each([
    {
      argv: [],
      description: "ESLint",
      message:
        "eslint isn't installed in {root}/node_modules; install it, or pass --no-eslint",
    },
    {
      argv: ["--no-eslint"],
      description: "Prettier",
      message: "prettier isn't installed in {root}/node_modules",
    },
  ])("fails when $description isn't installed", ({ argv, message }) => {
    // Given - a repo with no tools installed, and a file staged
    repo.remove();
    repo = createRepo(false);
    repo.write({ filePath: "a.js", text: CLEAN });
    repo.git("add", "a.js");

    // When - the hook runs
    const status = preCommit(...argv);

    // Then - it fails, naming the missing tool
    expect({ logged: logged(), status }).toEqual({
      logged: [`jj-kit-pre-commit: ${message.replace("{root}", repo.root)}`],
      status: 1,
    });
  });

  test("warns when the fixes undo every staged change", () => {
    // Given - a clean committed file, then a staged copy that only adds
    // what Prettier removes, staged whole and then partially
    repo.write({ filePath: "a.js", text: CLEAN });
    repo.git("add", "a.js");
    repo.git("commit", "--quiet", "--message=clean");

    repo.write({
      filePath: "a.js",
      text: CLEAN.replace("const x", "const  x"),
    });

    repo.git("add", "a.js");

    // When - the hook runs on each
    const fullStatus = preCommit();

    repo.write({
      filePath: "a.js",
      text: CLEAN.replace("const x", "const  x"),
    });

    repo.git("add", "a.js");
    repo.write({ filePath: "a.js", text: `${CLEAN}// unstaged\n` });
    const partialStatus = preCommit();

    // Then - each passes, warning that the commit is empty
    expect({ fullStatus, logged: logged(), partialStatus }).toEqual({
      fullStatus: 0,
      logged: [
        "jj-kit-pre-commit: the fixes undid every change staged since HEAD",
        "jj-kit-pre-commit: fixed the staged copy of a.js; its unstaged changes are left as they were, unfixed",
        "jj-kit-pre-commit: the fixes undid every change staged since HEAD",
      ],
      partialStatus: 0,
    });
  });

  test.each([
    {
      argv: ["--nope"],
      description: "an unknown flag",
      error: "Unknown option '--nope'",
    },
    {
      argv: ["--okf"],
      description: "--okf with no file",
      error: "Option '--okf <value>' argument missing",
    },
    {
      argv: ["--okf", "okf.ts", "--no-okf"],
      description: "--okf with --no-okf",
      error: "--okf and --no-okf can't go together",
    },
  ])("exits 2 on $description", ({ argv, error }) => {
    // Given - arguments the command doesn't take

    // When - the hook runs with them
    const status = preCommit(...argv);

    // Then - it prints the usage and exits 2
    expect({ logged: logged(), status }).toEqual({
      logged: [
        `jj-kit-pre-commit: ${error}`,
        "jj-kit-pre-commit: usage: jj-kit-pre-commit [--no-eslint] [--no-okf | --okf <file>]",
      ],
      status: 2,
    });
  });

  test("fails outside a git repo", () => {
    // Given - a folder that isn't a repo

    // When - the hook runs there
    const status = runPreCommit({ argv: [], cwd: "/", env: repo.env });

    // Then - it fails, naming the git call
    expect({ logged: logged(), status }).toEqual({
      logged: [
        "jj-kit-pre-commit: git rev-parse --show-toplevel exited with 128",
      ],
      status: 1,
    });
  });
});

describe("the second round", () => {
  beforeEach(openRepo);
  afterEach(closeRepo);

  /** How a file is staged, for a test that covers both. */
  const STAGINGS = [
    { description: "a fully staged file", isPartial: false },
    { description: "a partially staged file", isPartial: true },
  ];

  /** Stages `text` as `a.js`, whole or with an unstaged change after it. */
  function stage({
    isPartial,
    text,
  }: {
    /** Whether an unstaged change follows it. */
    isPartial: boolean;

    /** The text to stage. */
    text: string;
  }): void {
    if (isPartial) {
      stagePartially({ filePath: "a.js", staged: text });
    } else {
      repo.write({ filePath: "a.js", text });
      repo.git("add", "a.js");
    }
  }

  test.each(STAGINGS)(
    "pads a statement Prettier wraps, in $description",
    ({ isPartial }) => {
      // Given - a long one-line `const` between two others
      writePaddingConfig();
      stage({ isPartial, text: `const a = 1;\n${LONG}const c = 3;\n` });

      // When - the hook runs
      const status = preCommit();

      // Then - it's wrapped and padded, after two ESLint runs
      expect({
        runs: repo.read("runs.log"),
        staged: repo.staged("a.js"),
        status,
      }).toEqual({
        runs: "xx",
        staged: `const a = 1;\n\n${LONG_WRAPPED}\nconst c = 3;\n`,
        status: 0,
      });
    }
  );

  test.each(STAGINGS)(
    "pads a statement ESLint's own fix makes Prettier wrap, in $description",
    ({ isPartial }) => {
      // Given - a short arrow function, which ESLint gives braces
      writePaddingConfig();

      stage({
        isPartial,
        text: "const a = 1;\nconst f = () => a;\nconst c = 3;\n",
      });

      // When - the hook runs
      const status = preCommit();

      // Then - it's wrapped and padded
      expect({ staged: repo.staged("a.js"), status }).toEqual({
        staged:
          "const a = 1;\n\nconst f = () => {\n  return a;\n};\n\nconst c = 3;\n",
        status: 0,
      });
    }
  );

  test.each(STAGINGS)(
    "runs ESLint once when Prettier changes nothing, in $description",
    ({ isPartial }) => {
      // Given - a file both tools would leave alone
      writePaddingConfig();
      stage({ isPartial, text: CLEAN });

      // When - the hook runs
      const status = preCommit();

      // Then - there's no second run
      expect({ runs: repo.read("runs.log"), status }).toEqual({
        runs: "x",
        status: 0,
      });
    }
  );

  test("fails when Prettier can't parse a staged copy ESLint skips", () => {
    // Given - broken JSON, which the config doesn't match, partially staged
    writePaddingConfig();
    stagePartially({ filePath: "a.json", staged: '{"a":\n' });

    // When - the hook runs
    const status = preCommit();

    // Then - the commit stops, with the staged copy as it was
    expect({ staged: repo.staged("a.json"), status }).toEqual({
      staged: '{"a":\n',
      status: 1,
    });
  });

  test("runs ESLint once when it lints nothing Prettier changes", () => {
    // Given - a messy JSON file, which the config doesn't match, staged
    // whole, and another partially staged
    writePaddingConfig();
    stagePartially({ filePath: "b.json", staged: '{"b":2}\n' });
    repo.write({ filePath: "a.json", text: '{"a":1}' });
    repo.git("add", "a.json");

    // When - the hook runs
    const status = preCommit();

    // Then - each staging has its one run, and both files are formatted
    expect({
      runs: repo.read("runs.log"),
      staged: [repo.staged("a.json"), repo.staged("b.json")],
      status,
    }).toEqual({
      runs: "xx",
      staged: ['{ "a": 1 }\n', '{ "b": 2 }\n'],
      status: 0,
    });
  });

  test("covers only the files Prettier changed", () => {
    // Given - a file Prettier wraps beside a formatted one, and a config that
    // logs the second run's arguments
    writePaddingConfig(
      'appendFileSync("args.log", process.argv.slice(2).join(" "));'
    );

    repo.write({ filePath: "a.js", text: LONG });
    repo.write({ filePath: "b.js", text: CLEAN });
    repo.git("add", "a.js", "b.js");

    // When - the hook runs
    const status = preCommit();

    // Then - the second run gets the wrapped file alone
    expect({
      paths: repo.read("args.log").split(" -- ").at(-1),
      status,
    }).toEqual({ paths: "a.js", status: 0 });
  });

  test.each(STAGINGS)(
    "shows a warning once, at its last position, in $description",
    ({ isPartial }) => {
      // Given - an `alert` below a line Prettier wraps
      writePaddingConfig();
      stage({ isPartial, text: `${LONG}alert(b);\n` });

      // When - the hook runs
      const status = preCommit();

      // Then - it's shown once, below the wrapped lines and the blank one
      expect({
        status,
        warnings: logged().filter((line) => line.includes("warning")),
      }).toEqual({
        status: 0,
        warnings: [
          "jj-kit-pre-commit: a.js:6:1 warning Unexpected alert. (no-alert)",
        ],
      });
    }
  );

  test.each(STAGINGS)(
    "stops on an error only the formatted text has, in $description",
    ({ isPartial }) => {
      // Given - three long lines and a fixable arrow function, past the
      // config's 12 lines only once Prettier wraps them, and an `alert`
      writePaddingConfig();

      const text = `${LONG}${LONG.replace("b", "d")}${LONG.replace("b", "e")}const f = () => b;\nalert(f, d, e);\n`;

      stage({ isPartial, text });

      // When - the hook runs
      const status = preCommit();

      // Then - it names that error alone and why, and nothing changes
      expect({
        disk: repo.read("a.js"),
        logged: logged(),
        staged: repo.staged("a.js"),
        status,
      }).toEqual({
        disk: isPartial ? `${text}// unstaged\n` : text,
        logged: [
          expect.stringContaining("a.js error File has too many lines"),
          "jj-kit-pre-commit: ESLint reports this in a.js only once its own fix and Prettier have run, so run `eslint --fix`, then `prettier --write`, on the file, then fix it",
        ],
        staged: text,
        status: 1,
      });
    }
  );

  test("leaves a file with only a warning out of a second-run failure", () => {
    // Given - one file past the line limit once formatted, and one Prettier
    // changes that only has a warning
    writePaddingConfig();

    repo.write({
      filePath: "a.js",
      text: `${LONG}${LONG.replace("b", "d")}${LONG.replace("b", "e")}`,
    });

    repo.write({ filePath: "b.js", text: "alert(1)\n" });
    repo.git("add", "a.js", "b.js");

    // When - the hook runs
    const status = preCommit();

    // Then - only the first is named
    expect({
      isWarned: logged().some((line) => line.includes("b.js")),
      status,
    }).toEqual({ isWarned: false, status: 1 });
  });

  test.each(STAGINGS)(
    "puts the files back when ESLint can't run again, in $description",
    ({ isPartial }) => {
      // Given - a config that fails to load for the second run
      writePaddingConfig('throw new Error("second run");');
      stage({ isPartial, text: LONG });

      // When - the hook runs
      const status = preCommit();

      // Then - the commit stops, with nothing changed
      expect({
        disk: repo.read("a.js"),
        staged: repo.staged("a.js"),
        status,
      }).toEqual({
        disk: isPartial ? `${LONG}// unstaged\n` : LONG,
        staged: LONG,
        status: 1,
      });
    }
  );

  test.each(STAGINGS)(
    "puts the files back when Prettier fails the second time, in $description",
    ({ isPartial }) => {
      // Given - a Prettier config that breaks once ESLint has run twice
      writePaddingConfig(
        'appendFileSync("prettier.config.mjs", "throw new Error();");'
      );

      repo.write({
        filePath: "prettier.config.mjs",
        text: "export default {};\n",
      });

      stage({ isPartial, text: LONG });

      // When - the hook runs
      const status = preCommit();

      // Then - the commit stops, with nothing changed
      expect({
        disk: repo.read("a.js"),
        runs: repo.read("runs.log"),
        staged: repo.staged("a.js"),
        status,
      }).toEqual({
        disk: isPartial ? `${LONG}// unstaged\n` : LONG,
        runs: "xx",
        staged: LONG,
        status: 1,
      });
    }
  );
});
