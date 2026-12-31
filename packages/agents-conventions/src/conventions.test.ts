import { describe, expect, test } from "vitest";

import { SECTIONS } from "./conventions.ts";

/** A name an `off` comment can hold: lowercase words joined by hyphens. */
const NAME = /^[a-z]+(?:-[a-z]+)*$/u;

describe("SECTIONS", () => {
  test("gives every section and rule a name of its own", () => {
    // Given - each full name
    const names = SECTIONS.flatMap(({ name, rules }) => [
      name,
      ...rules.map((rule) => `${name}/${rule.name}`),
    ]);

    // When/Then - none repeats, and an off comment can hold each
    expect(new Set(names).size).toBe(names.length);

    expect(
      names
        .flatMap((name) => name.split("/"))
        .filter((name) => !NAME.test(name))
    ).toEqual([]);
  });
});
