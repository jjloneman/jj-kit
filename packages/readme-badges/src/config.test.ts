import { describe, expect, test } from "vitest";

import { parseConfig } from "./config.ts";
import { BadgeError } from "./errors.ts";

describe("parseConfig", () => {
  test.each<{ description: string; kit: unknown }>([
    { description: "no jj-kit key", kit: undefined },
    { description: "a jj-kit key with no badges", kit: { other: true } },
    { description: "a jj-kit key that isn't an object", kit: "yes" },
  ])("is empty for $description", ({ kit }) => {
    // Given - a manifest with no badge settings
    // When - they're read
    const config = parseConfig({
      file: "package.json",
      manifest: kit === undefined ? {} : { "jj-kit": kit },
    });

    // Then - there are none
    expect(config).toEqual({});
  });

  test("reads every setting", () => {
    // Given - every setting, set right
    const badges = {
      coverage: 100,
      okf: "docs/decisions/widget.md",
      pnpm: true,
      set: "repo",
    };

    // When - they're read
    const config = parseConfig({
      file: "package.json",
      manifest: { "jj-kit": { badges } },
    });

    // Then - they come back as written
    expect(config).toEqual(badges);
  });

  test.each<{ badges: unknown; description: string; message: string }>([
    {
      badges: ["coverage"],
      description: "badges that aren't an object",
      message: 'package.json: "jj-kit.badges" must be an object',
    },
    {
      badges: { colour: "red" },
      description: "an unknown setting",
      message:
        'package.json: "jj-kit.badges.colour" isn\'t a setting; use coverage, okf, pnpm, set',
    },
    {
      badges: { toString: 1 },
      description: "a setting named like an Object method",
      message:
        'package.json: "jj-kit.badges.toString" isn\'t a setting; use coverage, okf, pnpm, set',
    },
    {
      badges: { coverage: 101 },
      description: "a coverage over 100",
      message:
        'package.json: "jj-kit.badges.coverage" must be a number from 0 to 100',
    },
    {
      badges: { coverage: -1 },
      description: "a coverage under 0",
      message:
        'package.json: "jj-kit.badges.coverage" must be a number from 0 to 100',
    },
    {
      badges: { coverage: "100" },
      description: "a coverage as text",
      message:
        'package.json: "jj-kit.badges.coverage" must be a number from 0 to 100',
    },
    {
      badges: { okf: "docs/decisions/widget" },
      description: "a record that isn't Markdown",
      message:
        'package.json: "jj-kit.badges.okf" must be a repo-relative path to a ".md" record',
    },
    {
      badges: { okf: 1 },
      description: "a record that isn't text",
      message:
        'package.json: "jj-kit.badges.okf" must be a repo-relative path to a ".md" record',
    },
    {
      badges: { pnpm: "yes" },
      description: "a pnpm that isn't a boolean",
      message: 'package.json: "jj-kit.badges.pnpm" must be a boolean',
    },
    {
      badges: { set: "monorepo" },
      description: "an unknown set",
      message: 'package.json: "jj-kit.badges.set" must be "package" or "repo"',
    },
  ])("fails on $description", ({ badges, message }) => {
    // Given - a wrong setting
    // When - it's read
    // Then - it fails naming the setting
    expect(() =>
      parseConfig({
        file: "package.json",
        manifest: { "jj-kit": { badges } },
      })
    ).toThrow(new BadgeError(message));
  });
});
