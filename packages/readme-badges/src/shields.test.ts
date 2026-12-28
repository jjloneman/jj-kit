import { describe, expect, test } from "vitest";

import {
  encodeParentheses,
  encodeQuery,
  escapeStatic,
  isLastCommitBranch,
  isLastCommitPath,
  jsonImage,
  query,
  renderBadge,
  staticImage,
} from "./shields.ts";

describe("encodeParentheses", () => {
  test("encodes every parenthesis and nothing else", () => {
    // Given - a URL with parentheses and an encoded character
    const url = "https://example.com/a_(b)_(c)?d=%20*e";

    // When - it's encoded
    const encoded = encodeParentheses(url);

    // Then - only the parentheses change
    expect(encoded).toBe("https://example.com/a_%28b%29_%28c%29?d=%20*e");
  });
});

describe("encodeQuery", () => {
  test("encodes the characters encodeURIComponent leaves raw", () => {
    // Given - a pattern holding parentheses, a star, a quote and a bang
    const pattern = `okf_version: "(.*)"!'`;

    // When - it's encoded
    const encoded = encodeQuery(pattern);

    // Then - none is left raw, so a `)` can't end the Markdown link
    expect(encoded).toBe("okf_version%3A%20%22%28.%2A%29%22%21%27");
  });
});

describe("escapeStatic", () => {
  test.each([
    { description: "a dash", expected: "jj--kit", text: "jj-kit" },
    {
      description: "an underscore",
      expected: "widget__kit",
      text: "widget_kit",
    },
    {
      description: "a range with a space",
      expected: "%3E%3D22%20%3C25",
      text: ">=22 <25",
    },
    { description: "a slash", expected: "acme%2Fwidget", text: "acme/widget" },
  ])("escapes $description", ({ expected, text }) => {
    // Given - text for a static badge

    // When - it's escaped
    const escaped = escapeStatic(text);

    // Then - shields.io reads it back as the same text
    expect(escaped).toBe(expected);
  });
});

describe("isLastCommitBranch", () => {
  test.each([
    { branch: "release/v1", description: "a /", isTaken: true },
    { branch: "deploy@1", description: "an @", isTaken: true },
    { branch: "vs+vc/a", description: "a +", isTaken: true },
    { branch: "release/v1#2", description: "a #", isTaken: false },
  ])("is $isTaken for a branch with $description", ({ branch, isTaken }) => {
    // Given - a branch's name

    // When - it's checked
    const isAccepted = isLastCommitBranch(branch);

    // Then - it's what shields.io answered for that shape
    expect(isAccepted).toBe(isTaken);
  });
});

describe("isLastCommitPath", () => {
  test.each([
    { description: "the root", folder: "", isTaken: true },
    { description: "a scope", folder: "packages/@acme", isTaken: true },
    { description: "one #", folder: "C#/app", isTaken: true },
    { description: "two #", folder: "C#/F#", isTaken: false },
    { description: "a late colon", folder: "packages/a:b", isTaken: true },
    { description: "an early colon", folder: "a:b/app", isTaken: false },
    { description: "a colon after a #", folder: "C#:b", isTaken: true },
    { description: "a space", folder: "packages/my app", isTaken: false },
    { description: "an accent", folder: "packages/café", isTaken: false },
    { description: "a bracket", folder: "packages/[app]", isTaken: false },
    { description: "a percent sign", folder: "packages/100%", isTaken: true },
  ])("is $isTaken for $description", ({ folder, isTaken }) => {
    // Given - a folder's path

    // When - it's checked
    const isAccepted = isLastCommitPath(folder);

    // Then - it's what shields.io answered for that shape
    expect(isAccepted).toBe(isTaken);
  });
});

describe("jsonImage", () => {
  test("encodes the URL and the path to the value", () => {
    // Given - a file and a value in it
    const badge = {
      color: "blue",
      label: "VS Code",
      path: "$.engines.vscode",
      url: "https://example.com/package.json",
    };

    // When - the image URL is built
    const image = jsonImage(badge);

    // Then - it's shields.io's dynamic JSON route, its values encoded
    expect(image).toBe(
      "https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fexample.com%2Fpackage.json&query=%24.engines.vscode&label=VS%20Code&color=blue"
    );
  });
});

describe("query", () => {
  test("is empty with no parameters, and drops undefined values", () => {
    // Given - no parameters, and one left out

    // When - the queries are built
    const empty = query([]);

    const dropped = query([
      ["label", "CI"],
      ["color", undefined],
    ]);

    // Then - neither has a stray separator
    expect({ dropped, empty }).toEqual({ dropped: "?label=CI", empty: "" });
  });
});

describe("renderBadge", () => {
  test("writes a linked image", () => {
    // Given - a badge with no logo
    const image = staticImage({ color: "blue", label: "a", message: "b" });

    // When - it's written
    const line = renderBadge({ alt: "A", image, label: "a", link: "L" });

    // Then - it's one Markdown line
    expect(line).toBe("[![A](https://img.shields.io/badge/a-b-blue)](L)");
  });
});
