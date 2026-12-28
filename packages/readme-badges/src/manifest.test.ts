import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";

import { makeRepo, removeRepos } from "../test/fixture.ts";
import { BadgeError, messageOf } from "./errors.ts";
import {
  overlayPublishConfig,
  parseManifest,
  parseRepository,
  readManifest,
  readText,
} from "./manifest.ts";

describe("overlayPublishConfig", () => {
  test("lays the entry-point fields over the manifest's, and nothing else", () => {
    // Given - a manifest that points exports at its source
    const manifest = {
      exports: { ".": "./src/index.ts" },
      name: "@acme/widget",
      publishConfig: {
        access: "public",
        exports: { ".": { types: "./dist/index.d.ts" } },
        types: "./dist/index.d.ts",
      },
    };

    // When - publishConfig is laid over it
    const packed = overlayPublishConfig(manifest);

    // Then - exports and types come from publishConfig, access doesn't
    expect(packed).toEqual({
      ...manifest,
      exports: { ".": { types: "./dist/index.d.ts" } },
      types: "./dist/index.d.ts",
    });
  });

  test("leaves a manifest with no publishConfig as it is", () => {
    // Given - a manifest with no publishConfig
    const manifest = { name: "@acme/widget" };

    // When - publishConfig is laid over it

    // Then - nothing changes
    expect(overlayPublishConfig(manifest)).toEqual(manifest);
  });
});

describe("parseRepository", () => {
  test.each([
    {
      description: "an object with git+ and .git",
      repository: { url: "git+https://github.com/acme/widget_kit.git" },
    },
    {
      description: "a plain string",
      repository: "https://github.com/acme/widget_kit",
    },
    {
      description: "a string with a trailing slash",
      repository: "https://github.com/acme/widget_kit/",
    },
  ])("reads $description", ({ repository }) => {
    // Given - a repository field of that form

    // When - it's read
    const parsed = parseRepository({
      file: "package.json",
      manifest: { repository },
    });

    // Then - it names the owner and repo
    expect(parsed).toEqual({ name: "widget_kit", owner: "acme" });
  });

  test.each([
    { description: "no repository", repository: undefined },
    { description: "an object with no url", repository: { type: "git" } },
    { description: "shorthand", repository: "github:acme/widget_kit" },
    { description: "an SSH URL", repository: "git@github.com:acme/widget.git" },
    { description: "another host", repository: "https://gitlab.com/acme/w" },
  ])("fails on $description", ({ repository }) => {
    // Given - a repository field the badges can't read

    // When - it's read

    // Then - it fails naming the field
    expect(() =>
      parseRepository({
        file: "package.json",
        manifest: repository === undefined ? {} : { repository },
      })
    ).toThrow(
      new BadgeError(
        'package.json: "repository" must be a GitHub URL, such as "git+https://github.com/<owner>/<repo>.git"'
      )
    );
  });
});

describe("parseManifest", () => {
  test.each([
    {
      description: "invalid JSON",
      message: /^package\.json: isn't valid JSON \(/u,
      text: "{",
    },
    {
      description: "an array",
      message: /^package\.json: isn't a JSON object$/u,
      text: "[]",
    },
    {
      description: "null",
      message: /^package\.json: isn't a JSON object$/u,
      text: "null",
    },
  ])("fails on $description", ({ message, text }) => {
    // Given - text that isn't a manifest

    // When - it's parsed

    // Then - it fails naming the file
    expect(() => parseManifest({ file: "package.json", text })).toThrow(
      message
    );
  });
});

describe("readManifest", () => {
  afterEach(removeRepos);

  test("reads and parses a package.json", () => {
    // Given - a repo with a package's manifest
    const root = makeRepo();

    // When - it's read
    const manifest = readManifest({
      file: "package.json",
      path: path.join(root, "packages/widget/package.json"),
    });

    // Then - it's the fixture's
    expect(manifest.name).toBe("@acme/widget");
  });
});

describe("readText", () => {
  afterEach(removeRepos);

  test.each([
    { description: "named", file: "README.md", prefix: "README.md: " },
    { description: "unnamed", file: undefined, prefix: "" },
  ])("fails on a missing file, $description", ({ file, prefix }) => {
    // Given - a path with nothing there
    const missing = path.join(makeRepo(), "missing.md");

    // When - it's read
    let error: unknown;

    try {
      readText(
        file === undefined ? { path: missing } : { file, path: missing }
      );
    } catch (thrown: unknown) {
      error = thrown;
    }

    // Then - it fails naming the file, when named, and why
    expect({
      isBadgeError: error instanceof BadgeError,
      message: messageOf(error),
    }).toEqual({
      isBadgeError: true,
      message: expect.stringMatching(
        new RegExp(`^${prefix}can't be read \\(ENOENT`, "u")
      ) as unknown,
    });
  });
});
