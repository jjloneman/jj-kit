import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { mergeConfig } from "vitest/config";

import { createConfig } from "../src/index.ts";
import { makeRepo, removeRepos } from "./fixture.ts";

/** What opens every error about the globs. */
const PREFIX = "jj-kit-vitest-config: fix the coverage globs:\n- ";

describe("createConfig", () => {
  afterEach(removeRepos);

  test("gates every source file at 100%", () => {
    // Given - a repo with a module, its test and an entry file
    const root = makeRepo({
      "src/add.test.ts": "",
      "src/add.ts": "",
      "src/main.ts": "",
    });

    // When - its config is created
    const config = createConfig({
      exclude: { "src/main.ts": "only calls add()" },
      root,
      sources: ["src/**/*.ts"],
      tests: ["src/**/*.test.ts"],
    });

    // Then - the root is pinned, and the gate covers what the repo named
    expect(config).toEqual({
      root,
      test: {
        coverage: {
          exclude: ["src/main.ts"],
          include: ["src/**/*.ts"],
          provider: "v8",
          reporter: [
            "html",
            "json",
            "json-summary",
            "text",
            ["text", { file: "coverage.txt" }],
            [
              path.resolve(import.meta.dirname, "../src/non-empty-reporter.ts"),
              {},
            ],
          ],
          thresholds: { 100: true },
        },
        include: ["src/**/*.test.ts"],
      },
    });
  });

  test("passes projects on, and names no test files at the root", () => {
    // Given - a repo with one module
    const root = makeRepo({ "src/add.ts": "" });

    const projects = [{ test: { include: ["src/*.test.ts"], name: "node" } }];

    // When - its config is created with projects
    const { test: settings } = createConfig({
      projects,
      root,
      sources: ["src/**/*.ts"],
    });

    // Then - Vitest gets them as they are
    expect(settings).toHaveProperty("projects", projects);
    expect(settings).not.toHaveProperty("include");
  });

  test("keeps the gate when a repo merges in its own settings", () => {
    // Given - a repo's config
    const root = makeRepo({ "src/add.ts": "" });

    const base = createConfig({
      root,
      sources: ["src/**/*.ts"],
      tests: ["src/**/*.test.ts"],
    });

    // When - it adds a timeout with Vitest's own `mergeConfig`
    const merged = mergeConfig(base, { test: { testTimeout: 1000 } });

    // Then - both are set
    expect(merged).toMatchObject({
      test: { coverage: { thresholds: { 100: true } }, testTimeout: 1000 },
    });
  });

  test.each([
    {
      description: "no sources",
      expected: ["`sources` is empty, so nothing would be measured"],
      sources: [],
    },
    {
      description: "a source glob that matches nothing beside one that does",
      expected: ['`sources` has "lib/**", which matches no file to measure'],
      sources: ["src/**/*.ts", "lib/**"],
    },
    {
      description: "a source glob that matches only tests",
      expected: [
        '`sources` has "src/*.test.ts", which matches no file to measure',
      ],
      sources: ["src/**/*.ts", "src/*.test.ts"],
    },
    {
      description: "a source glob whose every file is excluded",
      exclude: { "src/main.ts": "an entry" },
      expected: [
        '`sources` has "src/main.ts", which matches no file to measure',
      ],
      sources: ["src/**/*.ts", "src/main.ts"],
    },
    {
      description: "a source glob that only takes files away",
      expected: [
        '`sources` has "!src/main.ts", which matches no file to measure; ' +
          "leave files out with `exclude`",
      ],
      sources: ["src/**/*.ts", "!src/main.ts"],
    },
    {
      description: "source globs that match only dependencies",
      expected: [
        '`sources` has "node_modules/vitest/*.js", which matches no file to ' +
          "measure",
      ],
      sources: ["node_modules/vitest/*.js"],
    },
    {
      description: "a source glob that matches only config files",
      expected: [
        '`sources` has "*.config.ts", which matches no file to measure',
      ],
      sources: ["src/**/*.ts", "*.config.ts"],
    },
    {
      description: "source globs that aren't inside the root",
      expected: ["", "/", "/lib/*.ts", "../lib/*.ts", "src/../../lib"].map(
        (source) =>
          `\`sources\` has "${source}", which isn't a path inside \`root\``
      ),
      sources: [
        "src/**/*.ts",
        "",
        "/",
        "/lib/*.ts",
        "../lib/*.ts",
        "src/../../lib",
      ],
    },
    {
      description: "a blank exclude",
      exclude: { "": "an entry" },
      expected: ['`exclude` has "", which matches no file in `sources`'],
      sources: ["src/**/*.ts"],
    },
    {
      description: "an exclude with a blank reason",
      exclude: { "src/main.ts": " " },
      expected: ['`exclude` gives no reason for "src/main.ts"'],
      sources: ["src/**/*.ts"],
    },
    {
      description: "an exclude that matches nothing",
      exclude: { "src/old.ts": "an entry" },
      expected: [
        '`exclude` has "src/old.ts", which matches no file in `sources`',
      ],
      sources: ["src/**/*.ts"],
    },
    {
      description: "an exclude that matches only tests",
      exclude: { "src/*.test.ts": "tests" },
      expected: [
        '`exclude` has "src/*.test.ts", which matches no file in `sources`',
      ],
      sources: ["src/**/*.ts"],
    },
    {
      description: "an exclude that names a folder",
      exclude: { "src/gen": "generated" },
      expected: [
        '`exclude` has "src/gen", which leaves out only untested files; ' +
          'write a folder as "<path>/**"',
      ],
      sources: ["src/**/*.ts"],
    },
    {
      description: "several problems at once",
      exclude: { "src/old.ts": "" },
      expected: [
        '`sources` has "lib/**", which matches no file to measure',
        '`exclude` gives no reason for "src/old.ts"',
        '`exclude` has "src/old.ts", which matches no file in `sources`',
      ],
      sources: ["src/**/*.ts", "lib/**"],
    },
  ])("refuses $description", ({ exclude = {}, expected, sources }) => {
    // Given - a repo with two modules, a test and a generated file
    const root = makeRepo({
      "src/add.test.ts": "",
      "src/add.ts": "",
      "src/gen/a.ts": "",
      "src/main.ts": "",
      "vitest.config.ts": "",
    });

    // When/Then - creating its config names every problem
    expect(() =>
      createConfig({ exclude, root, sources, tests: ["src/**/*.test.ts"] })
    ).toThrow(new Error(PREFIX + expected.join("\n- ")));
  });
});

describe("package.json", () => {
  test.each([{ description: "picomatch" }, { description: "tinyglobby" }])(
    "takes the installed Vitest's own range for $description",
    ({ description: name }) => {
      // Given - this package's manifest and the installed Vitest's
      const [own, vitest] = [
        path.resolve(import.meta.dirname, "../package.json"),
        createRequire(import.meta.url).resolve("vitest/package.json"),
      ].map(
        (file) =>
          JSON.parse(readFileSync(realpathSync(file), "utf8")) as {
            dependencies: Record<string, string>;
          }
      );

      // When/Then - the ranges match, so a consumer installs one copy
      expect(own?.dependencies[name]).toBeDefined();
      expect(own?.dependencies[name]).toBe(vitest?.dependencies[name]);
    }
  );
});
