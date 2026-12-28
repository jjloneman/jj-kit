/*
 * The hook's okf step, run whole over a scratch repo that keeps OKF records,
 * with the real okf-tools except where a test needs a broken one.
 */

import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  readdirSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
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

import { createRepo, NODE_MODULES, type Repo } from "../test/repo.ts";
import { readBundles } from "./okf.ts";
import { runPreCommit } from "./run-pre-commit.ts";

/** The one index every test's bundle has. */
const INDEX = "docs/index.md";

/**
 * An ESLint config that fails a Markdown line holding `BAD`, through a parser
 * that gives every file an empty program.
 */
const MARKDOWN_ESLINT_CONFIG = `const parser = {
  parse: (text) => ({
    body: [],
    comments: [],
    loc: {
      end: { column: 0, line: text.split("\\n").length },
      start: { column: 0, line: 1 },
    },
    range: [0, text.length],
    tokens: [],
    type: "Program",
  }),
};

const bad = {
  create: (context) => ({
    Program: () => {
      const index = context.sourceCode.lines.findIndex((line) =>
        line.includes("BAD")
      );

      if (index !== -1) {
        context.report({ loc: { column: 0, line: index + 1 }, message: "Bad." });
      }
    },
  }),
};

export default [
  {
    files: ["**/*.md"],
    languageOptions: { parser },
    plugins: { test: { rules: { bad } } },
    rules: { "test/bad": "error" },
  },
];
`;

/** okf-tools' package folder under a `node_modules`. */
const OKF_PACKAGE = "@jjloneman/okf-tools";

/** The real okf command's absolute path. */
const REAL_OKF: string = path.join(
  NODE_MODULES,
  OKF_PACKAGE,
  "dist/okf-bin.js"
);

let repo: Repo;
let stderr: MockInstance<typeof process.stderr.write>;

/**
 * Commits everything in the repo.
 *
 * @param message - the commit's message.
 */
function commitAll(message: string): void {
  repo.git("add", "--all");
  repo.git("commit", "--quiet", `--message=${message}`);
}

/** Creates a repo that holds a bundle of two records, all committed. */
function createBundle(): void {
  repo = createRepo();
  stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

  writeConfig();
  repo.write({ filePath: "docs/a.md", text: record({ title: "A" }) });
  repo.write({ filePath: "docs/b.md", text: record({ title: "B" }) });

  repo.write({
    filePath: INDEX,
    text: '---\nokf_version: "0.3"\ntitle: "D"\ndescription: "D."\n---\n\n# D\n',
  });

  writeIndex();
  commitAll("records");
}

/**
 * Installs an okf-tools whose command is a script of the test's own.
 *
 * @param script - the command's CommonJS source.
 */
function installFakeOkf(script: string): void {
  const folder = path.join(installWithoutOkf(), OKF_PACKAGE);

  mkdirSync(folder, { recursive: true });

  writeFileSync(
    path.join(folder, "package.json"),
    '{ "bin": { "okf": "okf.cjs" } }'
  );

  writeFileSync(path.join(folder, "okf.cjs"), script);
}

/**
 * Replaces the linked `node_modules` with one that holds the real ESLint and
 * Prettier, and no okf-tools.
 *
 * @returns the new folder's path.
 */
function installWithoutOkf(): string {
  const nodeModules = path.join(repo.root, "node_modules");

  unlinkSync(nodeModules);
  mkdirSync(nodeModules);

  for (const name of ["eslint", "prettier"]) {
    symlinkSync(path.join(NODE_MODULES, name), path.join(nodeModules, name));
  }

  return nodeModules;
}

/**
 * Collects what the hook logged.
 *
 * @returns each line it wrote to stderr, without the command's name.
 */
function logged(): string[] {
  return stderr.mock.calls.map(([chunk]) =>
    String(chunk).trimEnd().replace("jj-kit-pre-commit: ", "")
  );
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
 * Builds a record's text.
 *
 * @returns the record, clean unless its tags are out of order.
 */
function record({
  tags = ["a", "b"],
  title,
}: {
  /** Its tags, in the order written. */
  tags?: readonly string[];

  /** Its title. */
  title: string;
}): string {
  return `---
type: Decision
title: "${title}"
description: "About it."
tags:
${tags.map((tag) => `  - ${tag}\n`).join("")}status: draft
generated: { by: "x/y", at: "2026-01-01T00:00:00Z" }
---

# ${title}

- Text.
`;
}

/** Restores the spies and removes the repo. */
function removeBundle(): void {
  vi.restoreAllMocks();
  repo.remove();
}

/** Writes `package.json` with okf-tools' config. */
function writeConfig({
  bundles = ["docs"],
  ...config
}: {
  /** The bundles' folders. */
  bundles?: readonly string[];

  /** What okf does with an unsigned record. */
  drafts?: string;
} = {}): void {
  const okf = {
    bundles,
    rules: "recommended",
    verifiedBy: "human:o",
    ...config,
  };

  repo.write({
    filePath: "package.json",
    text: `${JSON.stringify({ okf }, null, 2)}\n`,
  });
}

/** Writes `docs/index.md` from the records on disk, as `okf index` does. */
function writeIndex(): void {
  execFileSync(process.execPath, [REAL_OKF, "index"], {
    cwd: repo.root,
    env: repo.env,
    stdio: "ignore",
  });
}

describe("the okf step", () => {
  beforeEach(createBundle);
  afterEach(removeBundle);

  test("fixes and re-stages a fully staged record", () => {
    // Given - a record with its tags out of order, staged whole
    repo.write({
      filePath: "docs/a.md",
      text: record({ tags: ["b", "a"], title: "A" }),
    });

    repo.git("add", "docs/a.md");

    // When - the hook runs
    const status = preCommit();

    // Then - the sorted tags are on disk and staged
    const fixed = record({ title: "A" });

    expect({
      disk: repo.read("docs/a.md"),
      logged: logged(),
      staged: repo.staged("docs/a.md"),
      status,
    }).toEqual({
      disk: fixed,
      logged: ["the fixes undid every change staged since HEAD"],
      staged: fixed,
      status: 0,
    });
  });

  test("leaves a wrapped description as Prettier wraps it", () => {
    // Given - a record with unsorted tags and a description over 80 columns,
    // which okf's fix writes on one line
    const long = `${"word ".repeat(30)}end.`;

    const text = record({ tags: ["b", "a"], title: "A" }).replace(
      "About it.",
      long
    );

    repo.write({
      filePath: ".prettierrc",
      text: '{ "proseWrap": "always" }\n',
    });

    repo.write({ filePath: "docs/a.md", text });
    repo.git("add", ".");

    // When - the hook runs
    const status = preCommit();

    // Then - the staged record passes Prettier's own check
    const check = (): string =>
      execFileSync(
        process.execPath,
        ["node_modules/prettier/bin/prettier.cjs", "--check", "docs/a.md"],
        { cwd: repo.root, encoding: "utf8", env: repo.env, stdio: "pipe" }
      );

    expect(status).toBe(0);
    expect(repo.read("docs/a.md")).toBe(repo.staged("docs/a.md"));
    expect(check).not.toThrow();
  });

  test("fixes only the staged copy of a partially staged record", () => {
    // Given - unsorted tags staged, with an unstaged line after them
    const messy = record({ tags: ["c", "a"], title: "A" });

    repo.write({ filePath: "docs/a.md", text: messy });
    repo.git("add", "docs/a.md");
    repo.write({ filePath: "docs/a.md", text: `${messy}- Unstaged.\n` });

    // When - the hook runs
    const status = preCommit();

    // Then - the index holds the fix, and the disk keeps the unstaged work
    expect({
      disk: repo.read("docs/a.md"),
      staged: repo.staged("docs/a.md"),
      status,
    }).toEqual({
      disk: `${messy}- Unstaged.\n`,
      staged: record({ tags: ["a", "c"], title: "A" }),
      status: 0,
    });
  });

  test("leaves another record out of the commit", () => {
    // Given - a clean record staged, and another with unsorted tags, not
    // staged
    const messy = record({ tags: ["b", "a"], title: "B" });

    repo.write({ filePath: "docs/b.md", text: messy });

    repo.write({
      filePath: "docs/a.md",
      text: `${record({ title: "A" })}- X.\n`,
    });

    repo.git("add", "docs/a.md");

    // When - the hook runs
    const status = preCommit();

    // Then - the other record is neither fixed, staged nor reported
    expect({
      disk: repo.read("docs/b.md"),
      logged: logged(),
      staged: repo.git("diff", "--cached", "--name-only"),
      status,
    }).toEqual({
      disk: messy,
      logged: [],
      staged: "docs/a.md\n",
      status: 0,
    });
  });

  test("stops on an error okf can't fix, and puts the files back", () => {
    // Given - two records with unsorted tags, one with an anchor, which okf
    // doesn't sort
    const messy = record({ tags: ["b", "a"], title: "B" });

    repo.write({
      filePath: "docs/a.md",
      text: record({ tags: ["b", "a"], title: "A" }).replace(
        "tags:",
        "tags: &anchor"
      ),
    });

    repo.write({ filePath: "docs/b.md", text: messy });
    repo.git("add", ".");

    // When - the hook runs
    const status = preCommit();

    // Then - it fails, naming the record, and changes nothing
    expect({
      disk: repo.read("docs/b.md"),
      staged: repo.staged("docs/b.md"),
      status,
    }).toEqual({ disk: messy, staged: messy, status: 1 });

    expect(logged()).toEqual([
      'docs/a.md:7 error tags aren\'t sorted: "a" comes after "b" (H002 tags-sorted)',
    ]);
  });

  test("gives no line number for a file okf's fix changed", () => {
    // Given - the same anchored tags, under a plain title, which okf quotes
    repo.write({
      filePath: "docs/a.md",
      text: record({ tags: ["b", "a"], title: "A" })
        .replace("tags:", "tags: &anchor")
        .replace('title: "A"', "title: A"),
    });

    repo.git("add", ".");

    // When - the hook runs
    const status = preCommit();

    // Then - the error left names the file alone
    expect({ logged: logged(), status }).toEqual({
      logged: [
        'docs/a.md error tags aren\'t sorted: "a" comes after "b" (H002 tags-sorted)',
      ],
      status: 1,
    });
  });

  test("prints a warning, and passes", () => {
    // Given - a record with no type, which okf only warns about
    repo.write({
      filePath: "docs/a.md",
      text: record({ title: "A" }).replace("type: Decision\n", ""),
    });

    repo.git("add", ".");

    // When - the hook runs
    const status = preCommit();

    // Then - the commit goes on
    expect(status).toBe(0);

    expect(logged()).toContainEqual(
      expect.stringMatching(
        /^docs\/a\.md:1 warning .* \(W120 not-a-concept\)$/u
      )
    );
  });

  test("reports a sign-off error without stopping the commit", () => {
    // Given - drafts set to block, and a draft staged
    writeConfig({ drafts: "block" });

    repo.write({
      filePath: "docs/a.md",
      text: `${record({ title: "A" })}- X.\n`,
    });

    repo.git("add", ".");

    // When - the hook runs
    const status = preCommit();

    // Then - it passes, and says the error doesn't stop the commit
    expect(status).toBe(0);

    expect(logged()).toContainEqual(
      expect.stringMatching(
        /^docs\/a\.md\S* error .* \(T001 .*\); this doesn't stop the commit$/u
      )
    );
  });

  test("stops on an unsigned record that isn't a draft", () => {
    // Given - a record no one signed off, staged as stable
    const unsigned = record({ title: "A" }).replace(
      "status: draft",
      "status: stable"
    );

    repo.write({ filePath: "docs/a.md", text: unsigned });
    repo.git("add", ".");

    // When - the hook runs
    const status = preCommit();

    // Then - it fails, since this one is a house rule, though it's about the
    // sign-off, and the record stays as staged
    expect({ staged: repo.staged("docs/a.md"), status }).toEqual({
      staged: unsigned,
      status: 1,
    });

    expect(logged()).toEqual([
      expect.stringMatching(
        /^docs\/a\.md:\d+ error .* \(H018 unsigned-not-draft\)$/u
      ),
    ]);
  });

  test("stops on a staged record okf can't read", () => {
    // Given - a record that isn't valid UTF-8
    writeFileSync(
      path.join(repo.root, "docs/a.md"),
      Buffer.from([0xff, 0xfe, 0x0a])
    );

    repo.git("add", ".");

    // When - the hook runs
    const status = preCommit();

    // Then - it fails, naming the record
    expect(status).toBe(1);
    expect(logged().join("\n")).toContain("docs/a.md");
  });

  test("passes while an unstaged record okf can't read is committed", () => {
    // Given - an unreadable record already committed, and another staged
    writeFileSync(
      path.join(repo.root, "docs/b.md"),
      Buffer.from([0xff, 0xfe, 0x0a])
    );

    commitAll("unreadable");

    repo.write({
      filePath: "docs/a.md",
      text: `${record({ title: "A" })}- X.\n`,
    });

    repo.git("add", ".");

    // When - the hook runs
    const status = preCommit();

    // Then - it passes, and the other record isn't named
    expect(status).toBe(0);
    expect(logged().join("\n")).not.toContain("docs/b.md");
  });

  test("adds an index the staged record made stale", () => {
    // Given - a record's new title staged, without the index
    repo.write({ filePath: "docs/a.md", text: record({ title: "New" }) });
    repo.git("add", "docs/a.md");

    // When - the hook runs
    const status = preCommit();

    // Then - the index is fixed on disk and in the commit, and it says so
    expect(status).toBe(0);
    expect(repo.staged(INDEX)).toContain("[New](a.md)");
    expect(repo.read(INDEX)).toBe(repo.staged(INDEX));

    expect(logged()).toEqual([
      "added docs/index.md to the commit, since it was out of date",
    ]);
  });

  test("stops on an error in an index it would add", () => {
    // Given - a committed index that repeats a key, which okf can't fix, and
    // a record's new title staged
    const broken = repo
      .read(INDEX)
      .replace('title: "D"', 'title: "D"\ntitle: "D"');

    repo.write({ filePath: INDEX, text: broken });
    commitAll("broken index");
    repo.write({ filePath: "docs/a.md", text: record({ title: "New" }) });
    repo.git("add", "docs/a.md");

    // When - the hook runs
    const status = preCommit();

    // Then - it fails, naming the index, and leaves it as it was
    expect({
      disk: repo.read(INDEX),
      logged: logged(),
      staged: repo.staged(INDEX),
      status,
    }).toEqual({
      disk: broken,
      logged: [
        "docs/index.md error frontmatter repeats a key; keys must be unique (§4) (E007 frontmatter-unique-keys)",
      ],
      staged: broken,
      status: 1,
    });
  });

  test("passes over an error in an index it doesn't add", () => {
    // Given - the same broken index, and a staged edit that leaves it current
    repo.write({
      filePath: INDEX,
      text: repo.read(INDEX).replace('title: "D"', 'title: "D"\ntitle: "D"'),
    });

    commitAll("broken index");

    repo.write({
      filePath: "docs/a.md",
      text: `${record({ title: "A" })}- X.\n`,
    });

    repo.git("add", "docs/a.md");

    // When - the hook runs
    const status = preCommit();

    // Then - the commit goes on, and the index isn't named
    expect({ logged: logged(), status }).toEqual({ logged: [], status: 0 });
  });

  test("reports ESLint's errors at the staged copy's line numbers", () => {
    // Given - ESLint failing a Markdown line that holds `BAD`, and a partially
    // staged record whose one-line tags okf's fix spreads over three lines
    repo.write({ filePath: "eslint.config.mjs", text: MARKDOWN_ESLINT_CONFIG });
    commitAll("lint markdown");

    const messy = record({ title: "A" })
      .replace("tags:\n  - a\n  - b\n", "tags: [a, b]\n")
      .replace("- Text.", "- BAD.");

    repo.write({ filePath: "docs/a.md", text: messy });
    repo.git("add", "docs/a.md");
    repo.write({ filePath: "docs/a.md", text: `${messy}- Unstaged.\n` });

    // When - the hook runs
    const status = preCommit();

    // Then - the error is on line 12, not line 14 of okf's text
    expect({ logged: logged(), status }).toEqual({
      logged: ["docs/a.md:12:1 error Bad. (test/bad)"],
      status: 1,
    });
  });

  test.each([
    { description: "a fully staged record", unstaged: "" },
    { description: "a partially staged record", unstaged: "- Unstaged.\n" },
  ])(
    "names an ESLint error only okf's text has, for $description",
    ({ unstaged }) => {
      // Given - one-line tags, and ESLint failing the line okf's fix gives one
      // of them
      repo.write({
        filePath: "eslint.config.mjs",
        text: MARKDOWN_ESLINT_CONFIG.replace(
          'line.includes("BAD")',
          'line === "  - a"'
        ),
      });

      const messy = record({ title: "A" }).replace(
        "tags:\n  - a\n  - b\n",
        "tags: [a, b]\n"
      );

      repo.git("add", "eslint.config.mjs");
      repo.write({ filePath: "docs/a.md", text: messy });
      repo.git("add", "docs/a.md");
      repo.write({ filePath: "docs/a.md", text: `${messy}${unstaged}` });

      // When - the hook runs
      const status = preCommit();

      // Then - it says why it stopped, with no line number, and changes nothing
      expect({
        disk: repo.read("docs/a.md"),
        logged: logged(),
        staged: repo.staged("docs/a.md"),
        status,
      }).toEqual({
        disk: `${messy}${unstaged}`,
        logged: ["docs/a.md error Bad. (test/bad)"],
        staged: messy,
        status: 1,
      });
    }
  );

  test("adds only the staged copy of an index with unstaged edits", () => {
    // Given - a new title staged, and an unstaged line in the index
    const edited = `${repo.read(INDEX)}\nUnstaged.\n`;

    repo.write({ filePath: INDEX, text: edited });
    repo.write({ filePath: "docs/a.md", text: record({ title: "New" }) });
    repo.git("add", "docs/a.md");

    // When - the hook runs
    const status = preCommit();

    // Then - the commit gets the fix, and the disk keeps the unstaged line
    expect(status).toBe(0);
    expect(repo.staged(INDEX)).toContain("[New](a.md)");
    expect(repo.staged(INDEX)).not.toContain("Unstaged");
    expect(repo.read(INDEX)).toBe(edited);
  });

  test("keeps an index on disk that describes an unstaged title", () => {
    // Given - the index staged with a record's new title, which isn't staged
    repo.write({ filePath: "docs/b.md", text: record({ title: "Later" }) });
    writeIndex();

    repo.write({
      filePath: "docs/a.md",
      text: `${record({ title: "A" })}- X.\n`,
    });

    repo.git("add", "docs/a.md", INDEX);

    const onDisk = repo.read(INDEX);

    // When - the hook runs
    const status = preCommit();

    // Then - the commit gets the committed title, and the disk keeps the new
    expect(status).toBe(0);
    expect(repo.staged(INDEX)).toContain("[B](b.md)");
    expect(repo.read(INDEX)).toBe(onDisk);

    expect(logged()).toEqual([
      "fixed the staged copy of docs/index.md alone, since a Markdown file beside or below it has unstaged changes",
    ]);
  });

  test("keeps an assume-unchanged index off the disk the same way", () => {
    // Given - the same, with the index's assume-unchanged bit set
    repo.write({ filePath: "docs/b.md", text: record({ title: "Later" }) });
    writeIndex();

    repo.write({
      filePath: "docs/a.md",
      text: `${record({ title: "A" })}- X.\n`,
    });

    repo.git("add", "docs/a.md", INDEX);
    repo.git("update-index", "--assume-unchanged", INDEX);

    const onDisk = repo.read(INDEX);

    // When - the hook runs
    const status = preCommit();

    // Then - only the staged copy changed
    expect(status).toBe(0);
    expect(repo.staged(INDEX)).toContain("[B](b.md)");
    expect(repo.read(INDEX)).toBe(onDisk);
  });

  test("leaves an old stale index alone for a file elsewhere", () => {
    // Given - a stale index committed, and a README staged outside the bundle
    repo.write({ filePath: "docs/a.md", text: record({ title: "New" }) });
    commitAll("stale");
    repo.write({ filePath: "other/README.md", text: "# Readme\n" });
    repo.git("add", ".");

    // When - the hook runs
    const status = preCommit();

    // Then - only the README is in the commit
    expect({
      logged: logged(),
      staged: repo.git("diff", "--cached", "--name-only"),
      status,
    }).toEqual({ logged: [], staged: "other/README.md\n", status: 0 });
  });

  test("passes while a configured bundle has nothing tracked", () => {
    // Given - a second bundle whose records are all untracked
    writeConfig({ bundles: ["docs", "later"] });

    repo.write({
      filePath: "docs/a.md",
      text: record({ tags: ["b", "a"], title: "A" }),
    });

    repo.git("add", ".");

    // When - the hook runs
    const status = preCommit();

    // Then - the staged record is still fixed
    expect({ staged: repo.staged("docs/a.md"), status }).toEqual({
      staged: record({ title: "A" }),
      status: 0,
    });
  });

  test("fails with okf's own error when it can't run", () => {
    // Given - a bundle outside the repo, which okf refuses
    writeConfig({ bundles: ["../outside"] });
    repo.write({ filePath: "docs/a.md", text: record({ title: "New" }) });
    repo.git("add", ".");

    // When - the hook runs
    const status = preCommit();

    // Then - okf's error comes first, then how to skip it
    const okf = path.join(
      repo.root,
      "node_modules",
      OKF_PACKAGE,
      "dist/okf-bin.js"
    );

    expect(status).toBe(1);

    expect(logged()).toEqual([
      expect.stringContaining("is outside the repo"),
      `couldn't check the staged records: ${okf} exited with 1 and printed nothing; fix that, or pass --no-okf`,
    ]);
  });

  test.each([
    { description: "from the repo root", folder: "." },
    { description: "from a subfolder", folder: "docs" },
  ])("runs the .ts file --okf names, committed $description", ({ folder }) => {
    // Given - a repo that installs no okf-tools and keeps okf's command as a
    // TypeScript file, not executable, and a record with unsorted tags
    installWithoutOkf();

    repo.write({
      filePath: "src/okf.ts",
      text: `const command: string = ${JSON.stringify(REAL_OKF)};

await import(command);
`,
    });

    repo.write({
      filePath: "docs/a.md",
      text: record({ tags: ["c", "a"], title: "New" }),
    });

    repo.git("add", "docs/a.md");

    // When - the hook runs there, with the file's path from the repo root
    const status = runPreCommit({
      argv: ["--okf", "src/okf.ts"],
      cwd: path.join(repo.root, folder),
      env: repo.env,
    });

    // Then - the record and its line in the index are both fixed
    expect({
      isIndexed: repo.staged(INDEX).includes("[New](a.md)"),
      staged: repo.staged("docs/a.md"),
      status,
    }).toEqual({
      isIndexed: true,
      staged: record({ tags: ["a", "c"], title: "New" }),
      status: 0,
    });
  });

  test("fixes only the staged copy of a record with the file --okf names", () => {
    // Given - unsorted tags staged, with an unstaged line after them
    const messy = record({ tags: ["c", "a"], title: "A" });

    installWithoutOkf();
    repo.write({ filePath: "docs/a.md", text: messy });
    repo.git("add", "docs/a.md");
    repo.write({ filePath: "docs/a.md", text: `${messy}- Unstaged.\n` });

    // When - the hook runs with okf's real command, named by its full path
    const status = preCommit("--okf", REAL_OKF);

    // Then - the index holds the fix, and the disk keeps the unstaged work
    expect({
      disk: repo.read("docs/a.md"),
      staged: repo.staged("docs/a.md"),
      status,
    }).toEqual({
      disk: `${messy}- Unstaged.\n`,
      staged: record({ tags: ["a", "c"], title: "A" }),
      status: 0,
    });
  });

  test("runs the file --okf names, here a link, over an installed okf-tools", () => {
    // Given - an installed okf-tools that fails, and a link to a file that
    // reports nothing wrong, though it exits 1 as okf does for any finding
    installFakeOkf("process.exit(1);");

    repo.write({
      filePath: "real.cjs",
      text: `console.log('{"findings":[],"skipped":[]}');
process.exitCode = 1;
`,
    });

    symlinkSync("real.cjs", path.join(repo.root, "okf.cjs"));
    repo.write({ filePath: "docs/a.md", text: record({ title: "New" }) });
    repo.git("add", "docs/a.md");

    // When - the hook runs with the link
    const status = preCommit("--okf", "okf.cjs");

    // Then - the commit goes through
    expect({ logged: logged(), status }).toEqual({ logged: [], status: 0 });
  });

  test("runs the copy on disk of the file --okf names, not the staged one", () => {
    // Given - a staged file that fails, fixed on disk since
    repo.write({ filePath: "okf.cjs", text: "process.exit(1);\n" });
    repo.write({ filePath: "docs/a.md", text: record({ title: "New" }) });
    repo.git("add", "docs/a.md", "okf.cjs");

    repo.write({
      filePath: "okf.cjs",
      text: `console.log('{"findings":[],"skipped":[]}');\n`,
    });

    // When - the hook runs with it
    const status = preCommit("--okf", "okf.cjs");

    // Then - the commit goes through
    expect(status).toBe(0);
  });

  test.each([
    { description: "that isn't there", okfFile: "src/none.ts" },
    { description: "below a file", okfFile: "package.json/okf.ts" },
    { description: "that's a folder", okfFile: "docs" },
    { description: "that's empty", okfFile: "" },
    { description: "outside the repo", okfFile: "/nonexistent/okf.ts" },
  ])("stops when --okf names a path $description", ({ okfFile }) => {
    // Given - a staged record with unsorted tags
    repo.write({
      filePath: "docs/a.md",
      text: record({ tags: ["b", "a"], title: "New" }),
    });

    repo.git("add", "docs/a.md");

    // When - the hook runs with the path
    const status = preCommit(`--okf=${okfFile}`);

    // Then - the commit stops, naming it and the full path checked
    const okf = path.resolve(repo.root, okfFile);

    expect({ logged: logged(), status }).toEqual({
      logged: [`--okf names "${okfFile}", but ${okf} isn't a file`],
      status: 1,
    });
  });

  test.each([
    {
      description: "prints nothing",
      printed: "exited with 0 and printed nothing;",
      script: "",
    },
    {
      description: "crashes",
      printed: "exited with 1 and printed nothing;",
      script: 'throw new Error("Broken.");',
    },
    {
      description: "isn't JavaScript",
      printed: "exited with 1 and printed nothing;",
      script: "exec pnpm okf",
    },
    {
      description: "prints something before its report",
      printed: 'exited with 0 and printed "Hello." and no report;',
      script: `console.log('Hello.\\n{"findings":[],"skipped":[]}');`,
    },
    {
      description: "prints one long line",
      printed: `exited with 0 and printed "${"x".repeat(100)}" and no report;`,
      script: 'console.log("x".repeat(5000));',
    },
  ])("stops when the file --okf names $description", ({ printed, script }) => {
    // Given - such a file, and a staged record
    repo.write({ filePath: "okf.cjs", text: script });
    repo.write({ filePath: "docs/a.md", text: record({ title: "New" }) });
    repo.git("add", "docs/a.md");

    // When - the hook runs with it
    const status = preCommit("--okf", "okf.cjs");

    // Then - the commit stops, naming the file and what it did
    expect(status).toBe(1);

    expect(logged().at(-1)).toBe(
      `couldn't check the staged records: ${path.join(repo.root, "okf.cjs")} ${printed} fix that, or pass --no-okf`
    );
  });

  test("stops when the repo keeps records and has no okf", () => {
    // Given - no okf-tools, and a staged record
    const nodeModules = installWithoutOkf();

    repo.write({ filePath: "docs/a.md", text: record({ title: "New" }) });
    repo.git("add", "docs/a.md");

    // When - the hook runs without naming a file
    const status = preCommit();

    // Then - the commit stops, with each way out
    expect({ logged: logged(), status }).toEqual({
      logged: [
        `@jjloneman/okf-tools isn't installed in ${nodeModules}; install it, name okf's file with --okf <file>, or pass --no-okf`,
      ],
      status: 1,
    });
  });

  test("needs no okf for a commit with no Markdown", () => {
    // Given - no okf-tools, and a staged file that isn't Markdown
    installWithoutOkf();
    repo.write({ filePath: "a.json", text: "{}\n" });
    repo.git("add", "a.json");

    // When - the hook runs, even with a path that isn't there
    const statuses = [preCommit(), preCommit("--okf", "none.ts")];

    // Then - both pass
    expect({ logged: logged(), statuses }).toEqual({
      logged: [],
      statuses: [0, 0],
    });
  });

  test.each([
    { description: "null", output: "null" },
    { description: "a string", output: '"x"' },
    { description: "no findings", output: "{}" },
    { description: "findings that aren't a list", output: '{"findings":1}' },
    { description: "no skipped list", output: '{"findings":[]}' },
    {
      description: "a skipped value that isn't a list",
      output: '{"findings":[],"skipped":1}',
    },
  ])("fails on a report that holds $description", ({ output }) => {
    // Given - an okf-tools that prints something else
    installFakeOkf(`console.log(${JSON.stringify(output)});`);
    repo.write({ filePath: "docs/a.md", text: record({ title: "New" }) });
    repo.git("add", "docs/a.md");

    // When - the hook runs
    const status = preCommit();

    // Then - the commit stops
    expect(status).toBe(1);
    expect(logged().at(-1)).toContain("--no-okf");
  });

  test("adds no index when Prettier undoes okf's change to it", () => {
    // Given - an okf-tools that only adds blank lines to the index
    installFakeOkf(
      `require("node:fs").appendFileSync("${INDEX}", "\\n\\n");
console.log('{"findings":[],"skipped":[]}');`
    );

    repo.write({ filePath: "docs/a.md", text: record({ title: "New" }) });
    repo.git("add", "docs/a.md");

    // When - the hook runs
    const status = preCommit();

    // Then - the commit holds the record alone, and nothing is said
    expect({
      logged: logged(),
      staged: repo.git("diff", "--cached", "--name-only"),
      status,
    }).toEqual({ logged: [], staged: "docs/a.md\n", status: 0 });
  });

  test.each([
    { argv: ["--no-okf"], bundles: ["docs"], description: "--no-okf" },
    { argv: [], bundles: [], description: "no bundles" },
  ])("does nothing with $description", ({ argv, bundles }) => {
    // Given - no okf-tools, and a record with unsorted tags, staged
    const messy = record({ tags: ["b", "a"], title: "A" });

    writeConfig({ bundles });
    repo.git("add", "package.json");
    installWithoutOkf();
    repo.write({ filePath: "docs/a.md", text: messy });
    repo.git("add", "docs/a.md");

    // When - the hook runs
    const status = preCommit(...argv);

    // Then - the record is committed as it is
    expect({
      logged: logged(),
      staged: repo.staged("docs/a.md"),
      status,
    }).toEqual({ logged: [], staged: messy, status: 0 });
  });

  test("fixes a record in a repo that keeps its settings in okf.config.json", () => {
    // Given - the settings moved there, with a comment, and a record with
    // unsorted tags
    repo.git("rm", "--quiet", "package.json");

    repo.write({
      filePath: "okf.config.json",
      text: `{
  // The one bundle.
  "bundles": ["docs"],
  "rules": "recommended",
  "verifiedBy": "human:o"
}
`,
    });

    repo.git("add", "okf.config.json");
    commitAll("move the settings");

    repo.write({
      filePath: "docs/a.md",
      text: record({ tags: ["b", "a"], title: "A" }),
    });

    repo.git("add", "docs/a.md");

    // When - the hook runs
    const status = preCommit();

    // Then - the tags are sorted
    expect({ staged: repo.staged("docs/a.md"), status }).toEqual({
      staged: record({ title: "A" }),
      status: 0,
    });
  });

  test.each([
    {
      description: "a broken okf.config.json",
      hasPackageConfig: false,
      text: '{ "bundles": ["docs"',
    },
    {
      description: "an okf.config.json whose bundles aren't a list",
      hasPackageConfig: false,
      text: '{ "bundles": "docs" }\n',
    },
    {
      description: "settings in both files",
      hasPackageConfig: true,
      text: '{ "bundles": ["docs"] }\n',
    },
  ])("stops with okf's own error on $description", (row) => {
    // Given - a config okf refuses, committed, and a staged record
    if (!row.hasPackageConfig) {
      repo.git("rm", "--quiet", "package.json");
    }

    repo.write({ filePath: "okf.config.json", text: row.text });
    commitAll("config");
    repo.write({ filePath: "docs/a.md", text: record({ title: "New" }) });
    repo.git("add", "docs/a.md");

    // When - the hook runs
    const status = preCommit();

    // Then - okf names the file, and the commit stops
    const output = logged().join("\n");

    expect(status).toBe(1);
    expect(output).toContain("okf.config.json");
    expect(output).toContain("couldn't check the staged records");
  });

  test("passes a commit that lacks an okf.config.json marked to add", () => {
    // Given - a repo with no okf settings committed, and a staged file
    repo.git("rm", "--quiet", "package.json");
    repo.write({ filePath: "okf.config.json", text: '{"bundles":["docs"]}' });
    repo.git("add", "--intent-to-add", "okf.config.json");
    repo.write({ filePath: "docs/a.md", text: record({ title: "New" }) });
    repo.git("add", "docs/a.md");

    // When - the hook runs
    const status = preCommit();

    // Then - it passes, with nothing from okf
    expect({ logged: logged(), status }).toEqual({ logged: [], status: 0 });
  });

  test("removes its temp folder", () => {
    // Given - a temp folder of the test's own
    const temp = path.join(repo.root, "node_modules.tmp");

    mkdirSync(temp);
    vi.stubEnv("TMPDIR", temp);
    repo.write({ filePath: "docs/a.md", text: record({ title: "New" }) });
    repo.git("add", "docs/a.md");

    // When - the hook runs
    const status = preCommit();

    vi.unstubAllEnvs();

    // Then - nothing is left in it
    const left = readdirSync(temp);

    rmSync(temp, { recursive: true });
    expect({ left, status }).toEqual({ left: [], status: 0 });
  });
});

describe("readBundles", () => {
  beforeEach(createBundle);
  afterEach(removeBundle);

  test.each([
    { description: "no package.json", expected: undefined, text: undefined },
    { description: "broken JSON", expected: undefined, text: "{" },
    { description: "a null manifest", expected: undefined, text: "null" },
    { description: "no okf config", expected: undefined, text: "{}" },
    { description: "a null config", expected: undefined, text: '{"okf":null}' },
    {
      description: "bundles that aren't a list",
      expected: undefined,
      text: '{"okf":{"bundles":"docs"}}',
    },
    {
      description: "a list, less what isn't a string",
      expected: ["docs"],
      text: '{"okf":{"bundles":["docs",1]}}',
    },
  ])("reads $description", ({ expected, text }) => {
    // Given - a staged manifest, or none, and another on disk
    repo.git("rm", "--quiet", "--cached", "package.json");

    if (text !== undefined) {
      repo.write({ filePath: "package.json", text });
      repo.git("add", "package.json");
    }

    repo.write({
      filePath: "package.json",
      text: '{"okf":{"bundles":["disk"]}}',
    });

    // When - its bundles are read
    const bundles = readBundles({ env: repo.env, root: repo.root });

    // Then - they come from the index
    expect(bundles).toEqual(expected);
  });

  test.each([
    {
      description: "comments and trailing commas",
      expected: ["notes"],
      text: '{\n  // why\n  "bundles": ["notes" /* one */,],\n}\n',
    },
    {
      description: "a byte order mark",
      expected: ["notes"],
      text: '\uFEFF{"bundles":["notes"]}',
    },
    { description: "no bundles", expected: [], text: "{}" },
    { description: "a null config", expected: [], text: "null" },
    {
      description: "bundles that aren't a list",
      expected: [],
      text: '{"bundles":"notes"}',
    },
    { description: "broken JSON", expected: [], text: '{"bundles":["notes"' },
    { description: "an empty file", expected: [], text: "" },
  ])("reads okf.config.json with $description", ({ expected, text }) => {
    // Given - a staged okf.config.json beside package.json's okf key, and
    // another on disk
    repo.write({ filePath: "okf.config.json", text });
    repo.git("add", "okf.config.json");

    repo.write({
      filePath: "okf.config.json",
      text: '{"bundles":["disk"]}',
    });

    // When - its bundles are read
    const bundles = readBundles({ env: repo.env, root: repo.root });

    // Then - they come from its staged copy alone
    expect(bundles).toEqual(expected);
  });

  test("reads package.json when okf.config.json is only marked to add", () => {
    // Given - a config the commit lacks, beside package.json's okf key
    repo.write({
      filePath: "okf.config.json",
      text: '{"bundles":["notes"]}',
    });

    repo.git("add", "--intent-to-add", "okf.config.json");

    // When - its bundles are read
    const bundles = readBundles({ env: repo.env, root: repo.root });

    // Then - they come from package.json
    expect(bundles).toEqual(["docs"]);
  });
});
