import { describe, expect, test } from "vitest";

import { EVERYTHING, SHA, TAGS } from "../test/fixture.ts";
import { releaseOf } from "./files/repo.ts";
import { pickVersions } from "./kit-versions.ts";

describe("pickVersions", () => {
  test("picks each piece's newest release, by number", () => {
    // When - each piece has a 0.9.0 and a 0.10.0
    const kit = pickVersions({ answers: EVERYTHING, released: TAGS.released });

    // Then - 0.10.0 is the newer one
    expect(kit.get("setup")).toEqual({ sha: SHA, version: "0.10.0" });
  });

  test("names every piece with no release", () => {
    // Given - releases of all but two pieces
    const released = new Map(TAGS.released);

    released.delete("setup");
    released.set("pr-title", new Map());

    // When/Then - both are named
    expect(() => pickVersions({ answers: EVERYTHING, released })).toThrow(
      "jj-kit hasn't released pr-title or setup yet"
    );
  });

  test("doesn't miss a piece the repo has no use for", () => {
    // Given - no release of a piece only public repos take
    const released = new Map(TAGS.released);

    released.delete("scorecard");

    // When - a private repo's are picked
    const kit = pickVersions({
      answers: { ...EVERYTHING, isPublic: false },
      released,
    });

    // Then - it isn't among them
    expect(kit.has("scorecard")).toBe(false);
  });
});

describe("releaseOf", () => {
  test("fails for a piece that wasn't picked", () => {
    // When/Then - a file builder naming one is a bug
    expect(() => releaseOf({ kit: new Map(), name: "setup" })).toThrow(
      "no release was picked for setup"
    );
  });
});
