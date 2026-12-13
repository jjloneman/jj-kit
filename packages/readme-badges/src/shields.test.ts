import { describe, expect, test } from "vitest";

import {
  encodeQuery,
  escapeStatic,
  query,
  renderBadge,
  staticImage,
} from "./shields.ts";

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
