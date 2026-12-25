import { describe, expect, test } from "vitest";

import {
  createConfig,
  DEFAULT_GITHUB_YAML_KEYS,
  githubYamlOrder,
  keyOrder,
  packageJsonOrder,
} from "../src/index.ts";
import { lintProject, reportsOf, source } from "./lint.ts";

/** A 40-character commit SHA, fabricated. */
const SHA = "0123456789abcdef0123456789abcdef01234567";

/** Allows the ESLint run its time, though no case here is typed. */
const TIMEOUT = 60_000;

/**
 * Builds a one-job workflow whose one step runs `uses`.
 *
 * @param uses - the step's `uses:` value and anything after it on the line.
 * @returns the workflow's YAML.
 */
function workflow(uses: string): string {
  return source(
    "name: x",
    "on: push",
    "jobs:",
    "  a:",
    "    runs-on: ubuntu-latest",
    "    steps:",
    `      - uses: ${uses}`
  );
}

describe("createConfig's JSON", { timeout: TIMEOUT }, () => {
  /*
   * The fixtures are JSON text rather than objects passed through
   * `JSON.stringify`, since `lint:fix` would sort an object literal's keys
   * into the very order a case is meant to break.
   */
  test("sorts JSON keys at every level", async () => {
    // Given - a JSON file with unsorted keys, at the top and nested
    const files = {
      "data.json": source("{", '  "b": 1,', '  "a": { "d": 1, "c": 1 }', "}"),
    };

    // When - it's linted
    const reports = await reportsOf({ files, ruleId: "jsonc/sort-keys" });

    // Then - both levels are reported, each at its out-of-order key
    expect(reports).toStrictEqual(["data.json:2", "data.json:3"]);
  });

  test("accepts package.json in the kit's order", async () => {
    // Given - name, version and description first, the rest alphabetized,
    // with conditions and ranges whose order carries meaning
    const files = {
      "package.json": source(
        "{",
        '  "name": "x",',
        '  "version": "1.0.0",',
        '  "description": "d",',
        '  "author": "a",',
        '  "exports": {',
        '    "./zsh": { "types": "./z.d.ts", "default": "./z.js" },',
        '    ".": "./i.js"',
        "  },",
        '  "files": ["src", "!src/*.test.ts", "dist"],',
        '  "imports": { "#z": "./z.js", "#a": "./a.js" },',
        '  "publishConfig": {',
        '    "access": "public",',
        '    "exports": { ".": { "types": "./d.d.ts", "default": "./d.js" } }',
        "  },",
        '  "scripts": { "build": "b", "postbuild": "p", "prebuild": "q" },',
        '  "typesVersions": { "*": { "z": ["z"], "a": ["a"] } }',
        "}"
      ),
    };

    // When - it's linted
    const reports = await reportsOf({ files, ruleId: "jsonc/sort-keys" });

    // Then - nothing is reported
    expect(reports).toStrictEqual([]);
  });

  test("reports package.json out of the kit's order", async () => {
    // Given - `author` before `name`, and unsorted nested objects
    const files = {
      "package.json": source(
        "{",
        '  "author": "a",',
        '  "name": "x",',
        '  "publishConfig": { "provenance": true, "access": "public" },',
        '  "scripts": { "test": "t", "build": "b" }',
        "}"
      ),
    };

    // When - it's linted
    const reports = await reportsOf({ files, ruleId: "jsonc/sort-keys" });

    // Then - the root and both nested objects are reported
    expect(reports).toStrictEqual([
      "package.json:2",
      "package.json:4",
      "package.json:5",
    ]);
  });

  test.each([
    {
      description: "reports a head the defaults don't name",
      expected: ["package.json:4"],
      packageJsonKeys: undefined,
    },
    {
      description: "takes a repo's own head keys",
      expected: [],
      packageJsonKeys: ["name", "version", "private", "description"],
    },
  ])("$description", async ({ expected, packageJsonKeys }) => {
    // Given - a manifest that opens with `private` after `version`
    const files = {
      "package.json": source(
        "{",
        '  "name": "x",',
        '  "version": "1.0.0",',
        '  "private": true,',
        '  "description": "d",',
        '  "scripts": { "test": "t", "build": "b" }',
        "}"
      ),
    };

    // When - it's linted, with or without `packageJsonKeys`
    const reports = await reportsOf({
      files,
      options: { packageJsonKeys },
      ruleId: "jsonc/sort-keys",
    });

    // Then - the head is reported only by default, and the nested sort holds
    expect(reports).toStrictEqual([...expected, "package.json:6"]);
  });

  test("exports the package.json order the config uses", () => {
    // Given - the config built with the defaults
    const config = createConfig({ tsconfigRootDir: import.meta.dirname });

    // When - its package.json block's options are read
    const block = config.find(
      ({ name }) => name === "jj-kit-eslint-config/package-json"
    );

    // Then - they're the helper's, so a repo wiring the rule by hand matches
    expect(block?.rules?.["jsonc/sort-keys"]).toStrictEqual([
      "error",
      ...packageJsonOrder(),
    ]);
  });

  test("builds a custom head with the defaults' exemptions", () => {
    // Given - a repo's own head keys

    // When - the helper builds the options
    const [head, ...rest] = packageJsonOrder({ keys: ["name", "private"] });

    // Then - only the root's head changes
    expect(head).toStrictEqual({
      order: [
        "name",
        "private",
        { order: { caseSensitive: false, type: "asc" } },
      ],
      pathPattern: "^$",
    });

    expect(rest).toStrictEqual(packageJsonOrder().slice(1));
  });

  test.each([
    {
      description: "allows comments in tsconfig.json",
      expected: [],
      file: "tsconfig.json",
      jsoncFiles: undefined,
    },
    {
      description: "allows comments in .vscode/*.json",
      expected: [],
      file: ".vscode/settings.json",
      jsoncFiles: undefined,
    },
    {
      description: "allows comments in okf.config.json",
      expected: [],
      file: "okf.config.json",
      jsoncFiles: undefined,
    },
    {
      description: "reports comments in plain JSON",
      expected: ["base.json:1"],
      file: "base.json",
      jsoncFiles: undefined,
    },
    {
      description: "allows comments in a repo's own JSONC files",
      expected: [],
      file: "base.json",
      jsoncFiles: ["base.json"],
    },
  ])("$description", async ({ expected, file, jsoncFiles }) => {
    // Given - a commented JSON file
    const files = { [file]: source("// why", "{}") };

    // When - it's linted
    const reports = await reportsOf({
      files,
      options: { jsoncFiles },
      ruleId: "jsonc/no-comments",
    });

    // Then - it's reported only outside the JSONC files
    expect(reports).toStrictEqual(expected);
  });

  test.each([
    {
      description: "lints JSON5, reporting only its unsorted keys",
      file: "config.json5",
      jsoncFiles: undefined,
    },
    {
      description: "keeps JSON5 under a jsoncFiles glob that reaches it",
      file: "conf/config.json5",
      jsoncFiles: ["conf/*"],
    },
  ])("$description", async ({ file, jsoncFiles }) => {
    // Given - JSON5 with a comment, unquoted keys, single quotes, a hex
    // number and trailing commas, its root keys out of order
    const files = {
      [file]: source(
        "// why",
        "{",
        "  b: 0x10,",
        "  a: { c: 'x', d: [+1, Infinity] },",
        "}"
      ),
    };

    // When - it's linted, with or without `jsoncFiles`
    const reports = await lintProject({ files, options: { jsoncFiles } });

    // Then - it parses, and only the key order is reported
    expect(reports).toStrictEqual([
      { file, line: 3, ruleId: "jsonc/sort-keys" },
    ]);
  });

  test("reports syntax JSON5 forbids", async () => {
    // Given - a template literal, which the parser reads but JSON5 forbids
    const files = { "config.json5": source("{ a: `x` }") };

    // When - it's linted
    const reports = await reportsOf({
      files,
      ruleId: "jsonc/no-template-literals",
    });

    // Then - it's reported
    expect(reports).toStrictEqual(["config.json5:1"]);
  });

  test("sorts package.json5 in the kit's order", async () => {
    // Given - pnpm's `package.json5`, with its head first and the rest sorted
    const files = {
      "package.json5": source(
        "{",
        "  name: 'x',",
        "  version: '1.0.0',",
        "  description: 'd',",
        "  author: 'a',",
        "}"
      ),
    };

    // When - it's linted
    const reports = await reportsOf({ files, ruleId: "jsonc/sort-keys" });

    // Then - nothing is reported
    expect(reports).toStrictEqual([]);
  });
});

describe("createConfig's YAML", { timeout: TIMEOUT }, () => {
  test("sorts plain YAML keys alphabetically", async () => {
    // Given - a YAML file outside GitHub's, with `name` after `jobs`
    const files = { "config.yml": source("jobs: 1", "name: x") };

    // When - it's linted
    const reports = await reportsOf({ files, ruleId: "yml/sort-keys" });

    // Then - nothing: alphabetical is its order
    expect(reports).toStrictEqual([]);
  });

  test.each([
    { description: "a workflow", file: ".github/workflows/ci.yml" },
    { description: "a .yaml config", file: ".github/dependabot.yaml" },
    { description: "a root action", file: "action.yml" },
    { description: "a .yaml action", file: "actions/setup/action.yaml" },
  ])("pins $description's identity first", async ({ file }) => {
    // Given - GitHub YAML in plain alphabetical order, `jobs` before `name`
    const files = { [file]: source("jobs: 1", "name: x", "on: push") };

    // When - it's linted
    const reports = await reportsOf({ files, ruleId: "yml/sort-keys" });

    // Then - `jobs` is reported, since `name` and `on` belong before it
    expect(reports).toStrictEqual([`${file}:1`]);
  });

  test.each([
    {
      description: "a workflow with its trigger first and jobs last",
      file: ".github/workflows/ci.yml",
      text: source(
        "name: x",
        "run-name: y",
        "on: push",
        "concurrency: z",
        "env: {}",
        "permissions: {}",
        "jobs:",
        "  a:",
        "    name: a",
        "    needs: b",
        "    if: true",
        "    permissions: {}",
        "    runs-on: x",
        "    strategy: {}",
        "    timeout-minutes: 1",
        "    steps:",
        "      - name: s",
        "        id: s",
        "        if: true",
        "        continue-on-error: true",
        "        env: {}",
        "        shell: bash",
        "        run: echo"
      ),
    },
    {
      description: "an action with runs last",
      file: "actions/x/action.yml",
      text: source(
        "name: x",
        "description: y",
        "author: z",
        "branding: {}",
        "inputs: {}",
        "outputs: {}",
        "runs:",
        "  using: composite",
        "  steps: []"
      ),
    },
    {
      description: "an issue form with body last",
      file: ".github/ISSUE_TEMPLATE/bug.yml",
      text: source(
        "name: x",
        "description: y",
        "assignees: []",
        "labels: []",
        "title: z",
        "body: []"
      ),
    },
  ])("accepts $description", async ({ file, text }) => {
    // Given - GitHub YAML with its pinned keys in place and the rest sorted
    const files = { [file]: text };

    // When - it's linted
    const reports = await reportsOf({ files, ruleId: "yml/sort-keys" });

    // Then - nothing is reported
    expect(reports).toStrictEqual([]);
  });

  test.each([
    {
      description: "a step's run above its env",
      expected: [".github/workflows/ci.yml:6"],
      text: source(
        "jobs:",
        "  a:",
        "    steps:",
        "      - name: s",
        "        if: true",
        "        run: echo",
        "        env: {}"
      ),
    },
    {
      description: "a step's id below its if",
      expected: [".github/workflows/ci.yml:5"],
      text: source(
        "jobs:",
        "  a:",
        "    steps:",
        "      - name: s",
        "        if: true",
        "        id: s"
      ),
    },
    {
      description: "a job's steps above its runs-on",
      expected: [".github/workflows/ci.yml:4"],
      text: source(
        "jobs:",
        "  a:",
        "    name: a",
        "    steps: []",
        "    runs-on: x"
      ),
    },
    {
      description: "a job's if above its needs",
      expected: [".github/workflows/ci.yml:3"],
      text: source("jobs:", "  a:", "    if: true", "    needs: b"),
    },
  ])("reports $description", async ({ expected, text }) => {
    // Given - a workflow with one key out of its pinned place
    const files = { ".github/workflows/ci.yml": text };

    // When - it's linted
    const reports = await reportsOf({ files, ruleId: "yml/sort-keys" });

    // Then - the out-of-place key is reported
    expect(reports).toStrictEqual(expected);
  });

  test.each([
    {
      description: "reports a step's id below its if by default",
      expected: [".github/workflows/ci.yml:5"],
      githubYamlKeys: undefined,
    },
    {
      description: "takes a repo's own step pins",
      expected: [],
      githubYamlKeys: { step: { first: ["name", "if"] } },
    },
  ])("$description", async ({ expected, githubYamlKeys }) => {
    // Given - a step with `id` after `if`
    const files = {
      ".github/workflows/ci.yml": source(
        "jobs:",
        "  a:",
        "    steps:",
        "      - name: s",
        "        if: true",
        "        id: s",
        "        run: echo"
      ),
    };

    // When - it's linted, with or without `githubYamlKeys`
    const reports = await reportsOf({
      files,
      options: { githubYamlKeys },
      ruleId: "yml/sort-keys",
    });

    // Then - `id` is reported only by default
    expect(reports).toStrictEqual(expected);
  });

  test("keeps the other mappings' pins when one is overridden", async () => {
    // Given - a workflow whose `jobs` comes before `name`
    const files = {
      ".github/workflows/ci.yml": source("jobs: {}", "name: x", "on: push"),
    };

    // When - it's linted with only the step's pins changed
    const reports = await reportsOf({
      files,
      options: { githubYamlKeys: { step: { first: ["name"] } } },
      ruleId: "yml/sort-keys",
    });

    // Then - the top level's pins still hold
    expect(reports).toStrictEqual([".github/workflows/ci.yml:1"]);
  });

  test("exports the GitHub YAML order the config uses", () => {
    // Given - the config built with the defaults
    const config = createConfig({ tsconfigRootDir: import.meta.dirname });

    // When - its GitHub YAML block's options are read
    const block = config.find(
      ({ name }) => name === "jj-kit-eslint-config/github-yaml"
    );

    // Then - they're the helper's, so a repo wiring the rule by hand matches
    expect(block?.rules?.["yml/sort-keys"]).toStrictEqual([
      "error",
      ...githubYamlOrder(),
    ]);
  });

  test("changes only the pins an override names", () => {
    // Given - an override of the top level's `last` alone

    // When - the helper builds the options
    const [top, ...rest] = githubYamlOrder({
      top: { last: ["jobs", "branding"] },
    });

    // Then - the top keeps its default `first`, and the rest are the defaults
    expect(top).toStrictEqual(
      keyOrder({
        first: DEFAULT_GITHUB_YAML_KEYS.top.first,
        last: ["jobs", "branding"],
        pathPattern: "^$",
      })
    );

    expect(rest).toStrictEqual(githubYamlOrder().slice(1));
  });

  test("builds a key order with pinned ends", () => {
    // Given - keys pinned first and last

    // When - the helper builds the option
    const option = keyOrder({ first: ["a"], last: ["z.y"], pathPattern: "^$" });

    // Then - the alphabetical group leaves out the last key, escaped
    expect(option).toStrictEqual({
      order: [
        "a",
        {
          keyPattern: String.raw`^(?!(?:z\.y)$)`,
          order: { caseSensitive: false, type: "asc" },
        },
        "z.y",
      ],
      pathPattern: "^$",
    });
  });

  test.each([
    {
      description: "reports a tag pin in a workflow",
      expected: [".github/workflows/ci.yml:7"],
      file: ".github/workflows/ci.yml",
      uses: "a/b@v1.2.3",
    },
    {
      description: "accepts a SHA pin with its tag",
      expected: [],
      file: ".github/workflows/ci.yml",
      uses: `a/b@${SHA} # v1.2.3`,
    },
    {
      description: "leaves YAML outside GitHub's alone",
      expected: [],
      file: "docs/example.yml",
      uses: "a/b@v1.2.3",
    },
  ])("$description", async ({ expected, file, uses }) => {
    // Given - a workflow step's `uses:`
    const files = { [file]: workflow(uses) };

    // When - it's linted
    const reports = await reportsOf({ files, ruleId: "jj-kit/pinned-uses" });

    // Then - only an unpinned one in GitHub's YAML is reported
    expect(reports).toStrictEqual(expected);
  });

  test.each([
    {
      description: "reports a cramped multi-key item in any YAML",
      expected: ["docs/example.yml:3"],
      file: "docs/example.yml",
    },
    {
      description: "reports a cramped multi-key item in GitHub's YAML",
      expected: [".github/workflows/ci.yml:3"],
      file: ".github/workflows/ci.yml",
    },
  ])("$description", async ({ expected, file }) => {
    // Given - a list whose multi-key item sits against the next one
    const files = { [file]: source("- a: 1", "  b: 2", "- c: 1") };

    // When - it's linted
    const reports = await reportsOf({
      files,
      ruleId: "jj-kit/multi-key-item-spacing",
    });

    // Then - the gap is reported wherever the YAML is
    expect(reports).toStrictEqual(expected);
  });

  test.each([
    {
      description: "reports a job name with no emoji in a workflow",
      expected: [".github/workflows/ci.yml:5"],
      file: ".github/workflows/ci.yml",
    },
    {
      description: "leaves YAML outside GitHub's alone",
      expected: [],
      file: "docs/example.yml",
    },
  ])("$description", async ({ expected, file }) => {
    // Given - a job named with no emoji
    const files = {
      [file]: source(
        "name: x",
        "on: push",
        "jobs:",
        "  a:",
        "    name: Tests",
        "    runs-on: ubuntu-latest"
      ),
    };

    // When - it's linted
    const reports = await reportsOf({
      files,
      ruleId: "jj-kit/emoji-job-step-names",
    });

    // Then - only GitHub's YAML is checked
    expect(reports).toStrictEqual(expected);
  });
});

describe("createConfig's comment length", { timeout: TIMEOUT }, () => {
  test.each([
    { description: "in any YAML", file: "docs/example.yml", opener: "#" },
    {
      description: "in GitHub's YAML",
      file: ".github/workflows/ci.yml",
      opener: "#",
    },
    { description: "in JSONC", file: "tsconfig.json", opener: "//" },
    { description: "in JSON5", file: "data.json5", opener: "//" },
  ])("reports a comment past 80 $description", async ({ file, opener }) => {
    // Given - a comment that ends at 81, then a value
    const comment = `${opener} ${"word ".repeat(20)}`.slice(0, 80);
    const files = { [file]: source(`${comment}w`, "{}") };

    // When - it's linted
    const reports = await reportsOf({
      files,
      ruleId: "jj-kit/max-comment-length",
    });

    // Then - the comment is reported
    expect(reports).toStrictEqual([`${file}:1`]);
  });

  test("leaves a pin's trailing tag alone, however long", async () => {
    // Given - a pinned step whose line runs to 87 with its tag
    const files = {
      ".github/workflows/ci.yml": workflow(
        `actions/upload-artifact@${SHA} # v1.2.3`
      ),
    };

    // When - it's linted
    const reports = await reportsOf({
      files,
      ruleId: "jj-kit/max-comment-length",
    });

    // Then - nothing is reported
    expect(reports).toStrictEqual([]);
  });
});
