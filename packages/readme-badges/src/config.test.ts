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
      codeql: true,
      coverage: 100,
      custom: [
        {
          alt: "Contributors",
          image: "https://img.shields.io/github/contributors/acme/widget_kit",
          label: "contributors",
          link: "https://github.com/acme/widget_kit/graphs/contributors",
        },
      ],
      dependencies: true,
      lastCommit: true,
      okf: "docs/decisions/widget.md",
      okfLabel: "📚 decisions",
      pnpm: true,
      prettier: true,
      release: true,
      scorecard: true,
      set: "repo",
      stars: true,
      typescript: false,
      vscode: true,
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
        'package.json: "jj-kit.badges.colour" isn\'t a setting; use codeql, coverage, custom, dependencies, lastCommit, okf, okfLabel, pnpm, prettier, release, scorecard, set, stars, typescript, vscode',
    },
    {
      badges: { toString: 1 },
      description: "a setting named like an Object method",
      message:
        'package.json: "jj-kit.badges.toString" isn\'t a setting; use codeql, coverage, custom, dependencies, lastCommit, okf, okfLabel, pnpm, prettier, release, scorecard, set, stars, typescript, vscode',
    },
    {
      badges: { custom: { alt: "Stars" } },
      description: "custom badges that aren't a list",
      message: 'package.json: "jj-kit.badges.custom" must be a list of badges',
    },
    {
      badges: { custom: ["stars"] },
      description: "a custom badge that isn't an object",
      message:
        'package.json: "jj-kit.badges.custom[0]" must be an object with alt, image, label, link',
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
      badges: { okfLabel: "📚 decisions" },
      description: "a label with no record",
      message:
        'package.json: "jj-kit.badges.okfLabel" needs "jj-kit.badges.okf", the record its badge links to',
    },
    {
      badges: { okfLabel: "📚 decisions", set: "repo" },
      description: "a label with no record, in the repo set too",
      message:
        'package.json: "jj-kit.badges.okfLabel" needs "jj-kit.badges.okf", the record its badge links to',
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

  test.each([
    { description: "codeql" },
    { description: "dependencies" },
    { description: "lastCommit" },
    { description: "pnpm" },
    { description: "prettier" },
    { description: "release" },
    { description: "scorecard" },
    { description: "stars" },
    { description: "typescript" },
    { description: "vscode" },
  ])("fails on $description with text in it", ({ description: setting }) => {
    // Given - an on-or-off setting with text in it
    const badges = { [setting]: "yes" };

    // When - it's read

    // Then - it fails naming the setting
    expect(() =>
      parseConfig({ file: "package.json", manifest: { "jj-kit": { badges } } })
    ).toThrow(
      new BadgeError(
        `package.json: "jj-kit.badges.${setting}" must be a boolean`
      )
    );
  });

  test.each<{ description: string; okfLabel: unknown }>([
    { description: "isn't text", okfLabel: 1 },
    { description: "is empty", okfLabel: "" },
    { description: "is an emoji alone", okfLabel: "📚" },
    { description: "is a zero-width space", okfLabel: "\u200B" },
    { description: "opens with a space", okfLabel: " decisions" },
    { description: "ends with a space", okfLabel: "decisions " },
    { description: "is a keycap emoji alone", okfLabel: "1️⃣" },
    { description: "holds a line break", okfLabel: "design\ndecisions" },
    { description: "holds a line separator", okfLabel: "📚\u2028decisions" },
    { description: "holds a paragraph separator", okfLabel: "a\u2029b" },
    { description: "holds half an emoji", okfLabel: "\uD83D decisions" },
  ])("fails on a label that $description", ({ okfLabel }) => {
    // Given - a label no badge could show well
    const badges = { okf: "docs/decisions/widget.md", okfLabel };

    // When - it's read

    // Then - it fails saying what a label needs
    expect(() =>
      parseConfig({ file: "package.json", manifest: { "jj-kit": { badges } } })
    ).toThrow(
      new BadgeError(
        'package.json: "jj-kit.badges.okfLabel" must be text with a letter or digit, no line breaks or control characters, and no space at either end'
      )
    );
  });

  test.each([
    { description: "plain text", okfLabel: "decisions" },
    { description: "an emoji and text", okfLabel: "📚 decisions" },
    { description: "a joined emoji and text", okfLabel: "👩‍💻 API" },
    { description: "a keycap emoji and text", okfLabel: "1️⃣ rules" },
    { description: "a digit", okfLabel: "3" },
    { description: "letters outside Latin", okfLabel: "決定" },
  ])("takes a label of $description", ({ okfLabel }) => {
    // Given - a label a badge can show
    const badges = { okf: "docs/decisions/widget.md", okfLabel };

    // When - it's read
    const config = parseConfig({
      file: "package.json",
      manifest: { "jj-kit": { badges } },
    });

    // Then - it comes back as written
    expect(config.okfLabel).toBe(okfLabel);
  });
});
