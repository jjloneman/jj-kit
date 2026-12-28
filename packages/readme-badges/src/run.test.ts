import {
  chmodSync,
  lstatSync,
  readdirSync,
  readFileSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { format, resolveConfig } from "prettier";
import { afterEach, describe, expect, test } from "vitest";

import {
  aliasComposed,
  COMPOSED,
  DECOMPOSED,
  json,
  makeRepo,
  PACKAGE_MANIFEST,
  removeRepos,
  REPOSITORY_URL,
  ROOT_MANIFEST,
} from "../test/fixture.ts";
import { START_MARKER } from "./markers.ts";
import { runReadmeBadges } from "./run.ts";

/** What a run printed and returned. */
type Outcome = {
  /** The exit code. */
  code: number;

  /** What it printed to standard error. */
  stderr: string;

  /** What it printed to standard output. */
  stdout: string;
};

/**
 * Reads a README in a scratch repo.
 *
 * @returns Its text.
 */
function readme({
  file,
  root,
}: {
  /** The README's path from the root. */
  file: string;

  /** The repo's root. */
  root: string;
}): string {
  return readFileSync(path.join(root, file), "utf8");
}

/**
 * Runs the command in a folder, collecting its output.
 *
 * @returns The exit code and output.
 */
function run({
  argv,
  cwd,
}: {
  /** The arguments. */
  argv: string[];

  /** The folder to run in. */
  cwd: string;
}): Outcome {
  let stderr = "";
  let stdout = "";

  const code = runReadmeBadges({
    argv,
    cwd,
    stderr: (text) => {
      stderr += text;
    },
    stdout: (text) => {
      stdout += text;
    },
  });

  return { code, stderr, stdout };
}

describe("runReadmeBadges", () => {
  afterEach(removeRepos);

  test("writes each README's row, then --check passes", () => {
    // Given - a repo whose root and package READMEs have no rows yet
    const root = makeRepo({ "README.md": "# widget_kit\n\n- A kit.\n" });

    // When - it writes both, then checks them
    const written = run({
      argv: ["README.md", "packages/widget/README.md"],
      cwd: root,
    });

    const checked = run({
      argv: ["--check", "README.md", "packages/widget/README.md"],
      cwd: root,
    });

    // Then - both were written, under their titles, and the check is clean
    expect({
      checked,
      packageLines: readme({ file: "packages/widget/README.md", root })
        .split("\n")
        .slice(0, 4),
      rootLines: readme({ file: "README.md", root }).split("\n").slice(0, 4),
      written,
    }).toEqual({
      checked: { code: 0, stderr: "", stdout: "" },
      packageLines: ["# @acme/widget", "", START_MARKER, ""],
      rootLines: ["# widget_kit", "", START_MARKER, ""],
      written: {
        code: 0,
        stderr: "",
        stdout:
          "jj-kit-readme-badges: updated README.md\n" +
          "jj-kit-readme-badges: updated packages/widget/README.md\n",
      },
    });
  });

  test("writes rows Prettier leaves as they are", async () => {
    // Given - a repo with both kinds of README written
    const root = makeRepo({ "README.md": "# widget_kit\n\n- A kit.\n" });

    run({ argv: ["README.md", "packages/widget/README.md"], cwd: root });

    // When - Prettier formats them with the kit's config
    const options = await resolveConfig(path.join(import.meta.dirname, "x.md"));

    const files = ["README.md", "packages/widget/README.md"].map((file) =>
      readme({ file, root })
    );

    const formatted = await Promise.all(
      files.map((text) => format(text, { ...options, parser: "markdown" }))
    );

    // Then - nothing changes
    expect(formatted).toEqual(files);
  });

  test("reads README.md in the cwd when none is named, and writes nothing when it matches", () => {
    // Given - a package README already written
    const root = makeRepo();
    const cwd = path.join(root, "packages/widget");

    run({ argv: [], cwd });

    // When - it runs again with no README named
    const again = run({ argv: [], cwd });

    // Then - nothing is written
    expect(again).toEqual({ code: 0, stderr: "", stdout: "" });
  });

  test("takes the set from jj-kit.badges over private", () => {
    // Given - a published package that asks for the repo row
    const manifest = {
      ...PACKAGE_MANIFEST,
      "jj-kit": { badges: { set: "repo" } },
    };

    const root = makeRepo({ "packages/widget/package.json": json(manifest) });

    // When - its row is written
    run({ argv: ["packages/widget/README.md"], cwd: root });

    // Then - it's the repo row, with a LICENSE link up to the root
    expect(readme({ file: "packages/widget/README.md", root })).toContain(
      "[![License: MIT](https://img.shields.io/github/license/acme/widget_kit?logo=opensourceinitiative&logoColor=white)](../../LICENSE)"
    );
  });

  test("names a decomposed folder in every URL as git on macOS commits it", () => {
    // Given - a README, its record and okf.bundles in a folder whose name is
    // decomposed, found by either form
    const manifest = {
      ...PACKAGE_MANIFEST,
      "jj-kit": { badges: { okf: `${DECOMPOSED}/docs/widget.md` } },
    };

    const root = makeRepo({
      [`${DECOMPOSED}/docs/index.md`]: 'okf_version: "0.2"\n',
      [`${DECOMPOSED}/docs/widget.md`]: "# Widget\n",
      [`${DECOMPOSED}/package.json`]: json(manifest),
      [`${DECOMPOSED}/README.md`]: "# @acme/widget\n",
      "package.json": json({
        ...ROOT_MANIFEST,
        okf: { bundles: [`${DECOMPOSED}/docs`] },
      }),
    });

    aliasComposed({ root });

    // When - its row is written
    const outcome = run({ argv: [`${DECOMPOSED}/README.md`], cwd: root });
    const row = readme({ file: `${DECOMPOSED}/README.md`, root });

    // Then - the folder, the record and its index are named composed
    expect(outcome.stderr).toBe("");
    expect(row).toContain("/widget_kit/tree/main/caf%C3%A9)");
    expect(row).toContain("/widget_kit/blob/main/caf%C3%A9/docs/widget.md)");
    expect(row).toContain("main%2Fcaf%25C3%25A9%2Fdocs%2Findex.md&");
  });

  test("tells a bundle from a folder whose name differs only in form", () => {
    // Given - a record in the decomposed folder, and okf.bundles naming the
    // composed one, which are one folder where the filesystem reads both alike
    const manifest = {
      ...PACKAGE_MANIFEST,
      "jj-kit": { badges: { okf: `${DECOMPOSED}/widget.md` } },
    };

    const root = makeRepo({
      [`${DECOMPOSED}/index.md`]: 'okf_version: "0.2"\n',
      [`${DECOMPOSED}/widget.md`]: "# Widget\n",
      // eslint-disable-next-line perfectionist/sort-objects -- in this order
      [`${COMPOSED}/index.md`]: 'okf_version: "0.2"\n',
      "package.json": json({ ...ROOT_MANIFEST, okf: { bundles: [COMPOSED] } }),
      "packages/widget/package.json": json(manifest),
    });

    const isOneFolder =
      readdirSync(root).filter((name) => name.normalize("NFC") === COMPOSED)
        .length === 1;

    // When - its row is written
    const outcome = run({ argv: ["packages/widget/README.md"], cwd: root });

    // Then - the record is in the bundle only when they're one
    expect(outcome.stderr.includes("isn't one of okf.bundles")).toBe(
      !isOneFolder
    );
  });

  test("reads --branch and --workflow", () => {
    // Given - a repo whose CI lives in build.yaml
    const root = makeRepo({ ".github/workflows/build.yaml": "name: B\n" });

    // When - its row is written for the trunk branch and that workflow
    run({
      argv: [
        "--branch",
        "trunk",
        "--workflow",
        "build.yaml",
        "packages/widget/README.md",
      ],
      cwd: root,
    });

    // Then - the CI badge reads that workflow on that branch
    expect(readme({ file: "packages/widget/README.md", root })).toContain(
      "[![CI status on trunk](https://img.shields.io/github/actions/workflow/status/acme/widget_kit/build.yaml?branch=trunk&label=CI&logo=githubactions&logoColor=white)](https://github.com/acme/widget_kit/actions/workflows/build.yaml?query=branch%3Atrunk)"
    );
  });

  test("encodes a --branch name in every URL, keeping its /", async () => {
    // Given - a package README with every badge that reads the branch, one
    // whose shields.io route refuses a # aside
    const manifest = {
      ...PACKAGE_MANIFEST,
      "jj-kit": {
        badges: {
          coverage: 100,
          dependencies: true,
          okf: "docs/decisions/widget.md",
          pnpm: true,
        },
      },
    };

    const root = makeRepo({ "packages/widget/package.json": json(manifest) });
    const file = "packages/widget/README.md";

    // When - its row is written for a branch with a # and parentheses
    const outcome = run({
      argv: ["--branch", "release/v1#2(b)", file],
      cwd: root,
    });

    const text = readme({ file, root });

    // Then - each link and fetched file names it encoded, and the row is one
    // Prettier leaves as it is
    const blob =
      "https://github.com/acme/widget_kit/blob/release/v1%232%28b%29";

    expect(outcome.code).toBe(0);
    expect(text).toContain(`(${blob}/LICENSE)`);
    expect(text).toContain(`(${blob}/packages/widget/package.json)`);
    expect(text).toContain(`(${blob}/docs/decisions/widget.md)`);

    expect(text).toContain(
      "/widget_kit/tree/release/v1%232%28b%29/packages/widget)"
    );

    expect(text).toContain(
      `url=${encodeURIComponent("https://raw.githubusercontent.com/acme/widget_kit/release/v1%232%28b%29/package.json")}&`
    );

    expect(text).toContain(
      "[![CI status on release/v1#2(b)](https://img.shields.io/github/actions/workflow/status/acme/widget_kit/ci.yml?branch=release%2Fv1%232%28b%29&"
    );

    expect(await format(text, { parser: "markdown" })).toBe(text);
  });

  test.each([
    { description: "main" },
    { description: "HEAD" },
    { description: "release/v1#2" },
    { description: "100%" },
    { description: "deploy@1" },
    { description: "a+b|c" },
    { description: 'it\'s-"ok"!' },
    { description: "caf\u00E9" },
  ])("takes the branch $description", ({ description: branch }) => {
    // Given - a repo

    // When - its row is written for a branch git allows
    const outcome = run({
      argv: ["--branch", branch, "packages/widget/README.md"],
      cwd: makeRepo(),
    });

    // Then - it's written
    expect(outcome.code).toBe(0);
  });

  test.each([
    {
      description: "no markers yet",
      expectedActual: "(no badge markers yet)",
      text: "# @acme/widget\n",
    },
    {
      description: "an empty row",
      expectedActual: "(empty row)",
      text: `# @acme/widget\n\n${START_MARKER}\n\n<!-- jj-kit-badges:end -->\n`,
    },
    {
      description: "a stale row",
      expectedActual: "[![old](x)](y)",
      text: `# @acme/widget\n\n${START_MARKER}\n\n[![old](x)](y)\n\n<!-- jj-kit-badges:end -->\n`,
    },
  ])(
    "--check reports a README with $description and exits 1",
    ({ expectedActual, text }) => {
      // Given - a README whose row differs
      const root = makeRepo({ "packages/widget/README.md": text });

      // When - it's checked
      const outcome = run({
        argv: ["--check", "packages/widget/README.md"],
        cwd: root,
      });

      const lines = outcome.stdout.split("\n");

      // Then - it prints both rows, changes nothing and exits 1
      expect({
        actual: lines.slice(1, 3),
        code: outcome.code,
        expectedHeader: lines[3],
        first: lines[0],
        unchanged: readme({ file: "packages/widget/README.md", root }) === text,
      }).toEqual({
        actual: ["--- actual", expectedActual],
        code: 1,
        expectedHeader: "+++ expected",
        first:
          "jj-kit-readme-badges: packages/widget/README.md: the badge row differs; run jj-kit-readme-badges to rewrite it",
        unchanged: true,
      });
    }
  );

  test("--check prints an empty expected row as a note", () => {
    // Given - a private package with no CI, whose row is empty, and a stale row
    const manifest = {
      private: true,
      repository: { type: "git", url: REPOSITORY_URL },
    };

    const root = makeRepo({
      ".github/workflows/ci.yml": null,
      ".github/workflows/scorecard.yml": null,
      LICENSE: null,
      "package.json": json(manifest),
      "packages/widget/package.json": json(manifest),
      "packages/widget/README.md": `# W\n\n${START_MARKER}\n\n[![old](x)](y)\n\n<!-- jj-kit-badges:end -->\n`,
      "pnpm-workspace.yaml": null,
    });

    // When - it's checked
    const outcome = run({
      argv: ["--check", "packages/widget/README.md"],
      cwd: root,
    });

    // Then - the expected row reads as empty
    expect(outcome.stdout.split("\n").slice(3, 5)).toEqual([
      "+++ expected",
      "(empty row)",
    ]);
  });

  test("reports every bad README, checks the rest, and exits 2", () => {
    // Given - one README with no title, one missing, and one that differs
    const root = makeRepo({ "README.md": "no title\n" });

    // When - all three are checked
    const outcome = run({
      argv: [
        "--check",
        "README.md",
        "missing/README.md",
        "packages/widget/README.md",
      ],
      cwd: root,
    });

    // Then - both errors and the difference are reported, and it exits 2
    expect({
      code: outcome.code,
      differs: outcome.stdout.startsWith(
        "jj-kit-readme-badges: packages/widget/README.md: the badge row differs"
      ),
      stderr: outcome.stderr.split("\n"),
    }).toEqual({
      code: 2,
      differs: true,
      stderr: [
        'jj-kit-readme-badges: README.md: has no "# " title to put the row under',
        expect.stringContaining(
          "missing/README.md: missing/package.json: can't be read (ENOENT"
        ) as unknown,
        "",
      ],
    });
  });

  test("writes nothing when any README fails", () => {
    // Given - a good README and one with no title
    const root = makeRepo({ "README.md": "no title\n" });

    // When - both are written
    const outcome = run({
      argv: ["packages/widget/README.md", "README.md"],
      cwd: root,
    });

    // Then - the good one is untouched, and it exits 2
    expect({
      code: outcome.code,
      stderr: outcome.stderr.split("\n").at(-2),
      untouched: readme({ file: "packages/widget/README.md", root }),
    }).toEqual({
      code: 2,
      stderr: "jj-kit-readme-badges: wrote nothing",
      untouched: "# @acme/widget\n\n- A widget.\n",
    });
  });

  test.each([
    { argv: [], description: "a write" },
    { argv: ["--check"], description: "--check" },
  ])(
    "exits 2 and writes nothing on $description with a setting whose file is missing",
    ({ argv }) => {
      // Given - a package that asks for a Scorecard badge with no workflow
      const root = makeRepo({
        ".github/workflows/scorecard.yml": null,
        "packages/widget/package.json": json({
          ...PACKAGE_MANIFEST,
          "jj-kit": { badges: { scorecard: true } },
        }),
      });

      // When - the command runs
      const outcome = run({
        argv: [...argv, "packages/widget/README.md"],
        cwd: root,
      });

      // Then - it names the setting, and the README is untouched
      expect({
        code: outcome.code,
        first: outcome.stderr.split("\n")[0],
        untouched: readme({ file: "packages/widget/README.md", root }),
      }).toEqual({
        code: 2,
        first:
          'jj-kit-readme-badges: packages/widget/README.md: "jj-kit.badges.scorecard" needs .github/workflows/scorecard.yml, the workflow that publishes the score',
        untouched: "# @acme/widget\n\n- A widget.\n",
      });
    }
  );

  test("exits 2 and writes nothing on a repo row's setting whose file is missing", () => {
    // Given - a private root that asks for a CodeQL badge with no workflow
    const root = makeRepo({
      "package.json": json({
        ...ROOT_MANIFEST,
        "jj-kit": { badges: { codeql: true } },
      }),
      "README.md": "# widget-kit\n",
    });

    // When - the command runs
    const outcome = run({ argv: ["README.md"], cwd: root });

    // Then - it names the setting, and the README is untouched
    expect({
      code: outcome.code,
      first: outcome.stderr.split("\n")[0],
      untouched: readme({ file: "README.md", root }),
    }).toEqual({
      code: 2,
      first:
        'jj-kit-readme-badges: README.md: "jj-kit.badges.codeql" needs .github/workflows/codeql.yml; GitHub\'s default CodeQL setup has no file, so show it with "jj-kit.badges.custom"',
      untouched: "# widget-kit\n",
    });
  });

  test("--check exits 1 once a setting is turned on, until the row is rewritten", () => {
    // Given - a README written with no settings, then a setting turned on
    const root = makeRepo();
    const argv = ["packages/widget/README.md"];

    run({ argv, cwd: root });

    writeFileSync(
      path.join(root, "packages/widget/package.json"),
      json({
        ...PACKAGE_MANIFEST,
        "jj-kit": { badges: { typescript: true } },
      })
    );

    // When - it's checked, rewritten and checked again
    const codes = [["--check", ...argv], argv, ["--check", ...argv]].map(
      (each) => run({ argv: each, cwd: root }).code
    );

    // Then - only the first check finds a difference
    expect(codes).toEqual([1, 0, 0]);
  });

  test("writes a symlinked README through its link, keeping its mode", () => {
    // Given - a package README that links to a read-only-for-others doc
    const root = makeRepo({
      "docs/widget.md": "# @acme/widget\n",
      "packages/widget/README.md": null,
    });

    const doc = path.join(root, "docs/widget.md");
    const link = path.join(root, "packages/widget/README.md");

    chmodSync(doc, 0o640);
    symlinkSync("../../docs/widget.md", link);

    // When - its row is written
    const outcome = run({ argv: ["packages/widget/README.md"], cwd: root });

    // Then - the link stays, and the doc it points to gets the row
    expect({
      code: outcome.code,
      hasRow: readFileSync(doc, "utf8").includes(START_MARKER),
      isLink: lstatSync(link).isSymbolicLink(),
      mode: statSync(doc).mode & 0o777,
    }).toEqual({ code: 0, hasRow: true, isLink: true, mode: 0o640 });
  });

  test("--check names a difference in the blank lines around the row", () => {
    // Given - a written README whose row lost its blank lines
    const root = makeRepo();

    run({ argv: ["packages/widget/README.md"], cwd: root });

    const file = path.join(root, "packages/widget/README.md");

    writeFileSync(
      file,
      readFileSync(file, "utf8").replaceAll(/\n\n(?=\[!\[|<!-- jj)/gu, "\n")
    );

    // When - it's checked
    const outcome = run({
      argv: ["--check", "packages/widget/README.md"],
      cwd: root,
    });

    // Then - it says the blank lines differ, and exits 1
    expect({ code: outcome.code, stdout: outcome.stdout }).toEqual({
      code: 1,
      stdout:
        "jj-kit-readme-badges: packages/widget/README.md: the badges match, but the blank lines or line endings between the markers differ; run jj-kit-readme-badges to rewrite them\n",
    });
  });

  test("stops and exits 2 when a README can't be written", () => {
    // Given - a package folder nobody can write to
    const root = makeRepo();
    const folder = path.join(root, "packages/widget");

    chmodSync(folder, 0o500);

    // When - its README is written
    const outcome = run({ argv: ["packages/widget/README.md"], cwd: root });

    chmodSync(folder, 0o700);

    // Then - it says which file and exits 2
    expect({
      code: outcome.code,
      stderr: outcome.stderr,
    }).toEqual({
      code: 2,
      stderr: expect.stringContaining(
        "packages/widget/README.md: can't be written (EACCES"
      ) as unknown,
    });
  });

  test.each([
    {
      argv: ["--colour"],
      description: "an unknown option",
      message: "Unknown option '--colour'",
    },
    {
      argv: ["--workflow", ".github/workflows/ci.yml"],
      description: "a workflow path, not a file name",
      message:
        "--workflow takes a file name under .github/workflows/, such as ci.yml",
    },
    {
      argv: ["--branch", ""],
      description: "an empty branch",
      message: "--branch takes a branch name",
    },
    ...["release 1", "a~1", "a:b", "a?", "a*b"].map((branch) => ({
      argv: ["--branch", branch],
      description: `the branch ${branch}, which git refuses`,
      message: "--branch takes a branch name git allows",
    })),
    {
      argv: ["--branch", "a]b"],
      description: "a branch that would end its alt text",
      message: "none of ] < { ` $$",
    },
    {
      argv: ["--branch", "a\u2028b"],
      description: "a branch that would break its line",
      message: "--branch takes a branch name git allows",
    },
  ])("exits 2 with the usage on $description", ({ argv, message }) => {
    // Given - a bad argument

    // When - the command runs
    const outcome = run({ argv, cwd: makeRepo() });

    // Then - it prints why and how to run it
    expect({
      code: outcome.code,
      first: outcome.stderr.split("\n")[0],
    }).toEqual({
      code: 2,
      first: expect.stringContaining(message) as unknown,
    });
  });

  test("shares one root's facts across its READMEs", () => {
    // Given - a root and a package README in one repo
    const root = makeRepo({
      "package.json": json(ROOT_MANIFEST),
      "README.md": "# widget_kit\n",
    });

    // When - both are written in one run
    const outcome = run({
      argv: ["README.md", "packages/widget/README.md"],
      cwd: root,
    });

    // Then - both are written
    expect(outcome.code).toBe(0);
  });
});
