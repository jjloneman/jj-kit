import { describe, expect, test } from "vitest";

import {
  isIgnored,
  isReleased,
  readChangelogModule,
  readChangesetConfig,
} from "./changeset-config.ts";

describe("readChangelogModule", () => {
  test.each([
    { description: "no config", expected: undefined, text: undefined },
    {
      description: "a config that isn't an object",
      expected: undefined,
      text: "null",
    },
    { description: "no changelog", expected: undefined, text: "{}" },
    {
      description: "changelog false",
      expected: undefined,
      text: '{"changelog":false}',
    },
    {
      description: "a package's name",
      expected: "@acme/changelog",
      text: '{"changelog":"@acme/changelog"}',
    },
    {
      description: "a path",
      expected: "../packages/changelog/src/index.ts",
      text: '{"changelog":"../packages/changelog/src/index.ts"}',
    },
    {
      description: "a module with its options",
      expected: "@acme/changelog",
      text: '{"changelog":["@acme/changelog",{"repo":"acme/widgets"}]}',
    },
    {
      description: "a list that opens with no module",
      expected: undefined,
      text: '{"changelog":[1,null]}',
    },
    {
      description: "an empty list",
      expected: undefined,
      text: '{"changelog":[]}',
    },
  ])("reads $description", ({ expected, text }) => {
    // Given - the config's text.

    // When - its formatter is read.
    const module = readChangelogModule(text);

    // Then - it's the module `changelog` names, if any.
    expect(module).toBe(expected);
  });
});

describe("readChangesetConfig", () => {
  test.each([
    {
      description: "no config",
      expected: {
        ignore: [],
        isPrivateVersioned: false,
      },
      text: undefined,
    },
    {
      description: "a config that isn't an object",
      expected: {
        ignore: [],
        isPrivateVersioned: false,
      },
      text: "null",
    },
    {
      description: "privatePackages true, with an ignore list",
      expected: {
        ignore: ["@acme/docs"],
        isPrivateVersioned: true,
      },
      text: '{"ignore":["@acme/docs"],"privatePackages":true}',
    },
    {
      description: "privatePackages false",
      expected: {
        ignore: [],
        isPrivateVersioned: false,
      },
      text: '{"privatePackages":false}',
    },
    {
      description: "an object with both",
      expected: { ignore: [], isPrivateVersioned: true },
      text: '{"privatePackages":{"tag":true,"version":true}}',
    },
    {
      description: "an object with version only",
      expected: {
        ignore: [],
        isPrivateVersioned: true,
      },
      text: '{"privatePackages":{"version":true}}',
    },
  ])("reads $description", ({ expected, text }) => {
    // Given - the config's text.

    // When - it's read.
    const config = readChangesetConfig(text);

    // Then - each setting is as written, or Changesets' default.
    expect(config).toStrictEqual(expected);
  });

  test.each([
    {
      description: "a privatePackages string",
      error: "privatePackages isn't valid",
      text: '{"privatePackages":"yes"}',
    },
    {
      description: "a null privatePackages",
      error: "privatePackages isn't valid",
      text: '{"privatePackages":null}',
    },
    {
      description: "an ignore that isn't a list",
      error: "ignore isn't valid",
      text: '{"ignore":"a"}',
    },
    {
      description: "an ignore entry that isn't a string",
      error: "ignore isn't valid",
      text: '{"ignore":[1]}',
    },
  ])("rejects $description", ({ error, text }) => {
    // Given - a setting of the wrong type.

    // When - it's read.
    const read = (): unknown => readChangesetConfig(text);

    // Then - it throws rather than guess.
    expect(read).toThrow(error);
  });
});

describe("isIgnored", () => {
  test.each([
    { description: "an exact name", name: "@acme/docs", shouldMatch: true },
    { description: "a glob", name: "@acme/example-a", shouldMatch: true },
    { description: "another package", name: "@acme/a", shouldMatch: false },
    {
      description: "a name a negation takes back",
      name: "@acme/example-core",
      shouldMatch: false,
    },
  ])("matches $description: $shouldMatch", ({ name, shouldMatch }) => {
    // Given - a config ignoring a name and a glob, less one negated name.
    const config = readChangesetConfig(
      '{"ignore":["@acme/docs","@acme/example-*","!@acme/example-core"]}'
    );

    // When - a name is checked.
    const isMatch = isIgnored({ config, name });

    // Then - only the ignored names match.
    expect(isMatch).toBe(shouldMatch);
  });

  test("a later entry ignores a name again", () => {
    // Given - a negation before the glob that covers it.
    const config = readChangesetConfig('{"ignore":["!@acme/new","@acme/*"]}');

    // When - the negated name is checked.
    const isMatch = isIgnored({ config, name: "@acme/new" });

    // Then - the later glob wins, as in Changesets.
    expect(isMatch).toBe(true);
  });
});

describe("isReleased", () => {
  /** A config ignoring `@acme/docs`, which leaves private packages out. */
  const CONFIG = readChangesetConfig('{"ignore":["@acme/docs"]}');

  /** The same config, versioning private packages. */
  const PRIVATE_CONFIG = readChangesetConfig(
    '{"ignore":["@acme/docs"],"privatePackages":{"version":true}}'
  );

  test.each([
    {
      description: "a public package",
      isPrivate: false,
      isPrivateVersioned: false,
      name: "@acme/a",
      shouldRelease: true,
      version: "1.0.0",
    },
    {
      description: "a private package, private not versioned",
      isPrivate: true,
      isPrivateVersioned: false,
      name: "@acme/a",
      shouldRelease: false,
      version: "1.0.0",
    },
    {
      description: "a private package, private versioned",
      isPrivate: true,
      isPrivateVersioned: true,
      name: "@acme/a",
      shouldRelease: true,
      version: "1.0.0",
    },
    {
      description: "an ignored package",
      isPrivate: false,
      isPrivateVersioned: false,
      name: "@acme/docs",
      shouldRelease: false,
      version: "1.0.0",
    },
    {
      description: "a nameless package",
      isPrivate: false,
      isPrivateVersioned: false,
      name: undefined,
      shouldRelease: false,
      version: "1.0.0",
    },
    {
      description: "an empty name",
      isPrivate: false,
      isPrivateVersioned: false,
      name: "",
      shouldRelease: false,
      version: "1.0.0",
    },
    {
      description: "a versionless package",
      isPrivate: false,
      isPrivateVersioned: false,
      name: "@acme/a",
      shouldRelease: false,
      version: undefined,
    },
    {
      description: "an empty version",
      isPrivate: false,
      isPrivateVersioned: false,
      name: "@acme/a",
      shouldRelease: false,
      version: "",
    },
  ])(
    "$description: $shouldRelease",
    ({ isPrivate, isPrivateVersioned, name, shouldRelease, version }) => {
      // Given - a package's name, version and privacy.

      // When - Changesets' skip rule is applied.
      const isResult = isReleased({
        config: isPrivateVersioned ? PRIVATE_CONFIG : CONFIG,
        isPrivate,
        name,
        version,
      });

      // Then - only a named, versioned, unignored package releases, and a
      // private one only while private packages are versioned.
      expect(isResult).toBe(shouldRelease);
    }
  );
});
