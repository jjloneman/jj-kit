import path from "node:path";
import { describe, expect, test } from "vitest";

import { readArgs } from "./args.ts";
import { UsageError } from "./errors.ts";

/** The folder each test runs in, which needn't exist. */
const CWD = path.join(path.sep, "work", "here");

describe("readArgs", () => {
  test("reads a name and every answer", () => {
    // When - every question is answered by a flag
    const command = readArgs({
      argv: ["demo", "--public", "--code", "--no-npm", "--github"],
      cwd: CWD,
    });

    // Then - the repo goes in a folder of its name
    expect(command).toEqual({
      dir: path.join(CWD, "demo"),
      given: { hasCode: true, isPublic: true, isPublished: false },
      isHere: false,
      packageName: "demo",
      shouldInstall: true,
      shouldSetUpGithub: true,
    });
  });

  test("leaves out the answers no flag gives", () => {
    // When - only a name is given, with no install
    const command = readArgs({ argv: ["demo", "--no-install"], cwd: CWD });

    // Then - nothing is assumed
    expect(command).toMatchObject({
      given: {},
      shouldInstall: false,
      shouldSetUpGithub: false,
    });
  });

  test("drops a scope from the folder", () => {
    // When - the name has a scope
    const command = readArgs({ argv: ["@ada/demo"], cwd: CWD });

    // Then - only the package keeps it
    expect(command).toMatchObject({
      dir: path.join(CWD, "demo"),
      packageName: "@ada/demo",
    });
  });

  test("takes this folder and its name for a dot", () => {
    // When - the name is a dot
    const command = readArgs({ argv: ["."], cwd: CWD });

    // Then - the folder is used as it is
    expect(command).toMatchObject({
      dir: CWD,
      isHere: true,
      packageName: "here",
    });
  });

  test.each([
    { description: "--help", flag: "--help" },
    { description: "its short form", flag: "-h" },
  ])("gives nothing for $description", ({ flag }) => {
    // When/Then - help wins over whatever else is there
    expect(readArgs({ argv: ["a", "b", flag], cwd: CWD })).toBeUndefined();
  });

  test.each([
    { argv: [], description: "no name", message: "give one name" },
    { argv: ["a", "b"], description: "two names", message: "give one name" },

    {
      argv: ["a", "--nope"],
      description: "an unknown flag",
      message: "Unknown option '--nope'",
    },

    {
      argv: ["a", "--public", "--private"],
      description: "two flags that disagree",
      message: "--public and --private contradict each other",
    },

    {
      argv: ["a", "--github", "--no-install"],
      description: "GitHub with no install",
      message: "--github needs the install",
    },
  ])("refuses $description", ({ argv, message }) => {
    // When/Then - the message says what's wrong
    expect(() => readArgs({ argv, cwd: CWD })).toThrow(
      expect.objectContaining({
        constructor: UsageError,
        message: expect.stringContaining(message) as string,
      })
    );
  });

  test.each([
    { description: "an uppercase letter", name: "Demo" },
    { description: "an uppercase letter in its scope", name: "@aDa/demo" },
    { description: "a leading dot", name: ".demo" },
    { description: "a path", name: "a/b" },
    { description: "a path out of the folder", name: "../demo" },
    { description: "a space", name: "a demo" },
    { description: "an ending GitHub drops", name: "demo.git" },
    { description: "a name npm refuses", name: "node_modules" },
    { description: "101 characters", name: "a".repeat(101) },
    { description: "a scope and nothing after it", name: "@ada/" },
  ])("refuses a name with $description", ({ name }) => {
    // When/Then - the message quotes the name
    expect(() => readArgs({ argv: [name], cwd: CWD })).toThrow(
      `${JSON.stringify(name)} can't name both`
    );
  });
});
