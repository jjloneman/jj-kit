/*
 * Holds the commit message check to what must agree with it: AGENTS.md's
 * table, the changelog formatter, the version PR's title and jj-kit's own
 * folders.
 */

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

import { parseConventionalSubject } from "../../changesets-changelog/src/index.ts";
import {
  checkSubject,
  type CommitSettings,
  DEFAULT_TYPES,
  isGitmoji,
} from "./commit-message.ts";
import { readCommitSettings } from "./commit-settings.ts";

/** The repo's root, three folders above this one. */
const ROOT = path.resolve(import.meta.dirname, "../../..");

/** A row of AGENTS.md's commit table: a type in backticks, then a gitmoji. */
const TABLE_ROW = /^\| `(?<type>\w+)`\s+\| (?<gitmoji>\S+)\s+\|/gmu;

/** A title the version PR's action gives when its caller sets none. */
const VERSION_TITLE = /default: "(?<title>chore\(release\)[^"]+)"/gu;

/** Emojis no default type takes, in each shape a repo's settings may hold. */
const OTHER_EMOJIS = ["🐞", "👍🏽", "🧑‍💻", "❤️", "🏳️‍🌈", "🤖"];

/** Emojis the changelog formatter can't read, so no setting may hold them. */
const UNREADABLE_EMOJIS = ["🇳🇱", "1️⃣", "#️⃣", "add", "*", ""];

/**
 * Reads a file from the repo's root.
 *
 * @param file - the file's path from there.
 * @returns its text.
 */
function readRepoFile(file: string): string {
  return readFileSync(path.join(ROOT, file), "utf8");
}

describe("the commit message check", () => {
  test("takes the types and emojis of AGENTS.md's table", () => {
    // Given - the table's rows, one emoji each
    const table = new Map<string, string[]>();

    for (const { groups } of readRepoFile("AGENTS.md").matchAll(TABLE_ROW)) {
      const type = groups?.type ?? "";

      table.set(type, [...(table.get(type) ?? []), groups?.gitmoji ?? ""]);
    }

    // When - comparing them with the defaults

    // Then - they're the same, in the same order
    expect([...DEFAULT_TYPES]).toEqual([...table]);
  });

  test.each(
    [...new Set([...DEFAULT_TYPES.values()].flat()), ...OTHER_EMOJIS].map(
      (emoji) => ({ description: emoji })
    )
  )(
    "passes $description only as the changelog reads it",
    ({ description: emoji }) => {
      // Given - a repo whose one type takes the emoji
      const settings: CommitSettings = {
        scopes: undefined,
        types: new Map([["feat", [emoji]]]),
      };

      const subject = `feat(web/v2.1)!: ${emoji} add a route`;

      // When - checking a subject and reading it as the changelog does
      const problems = checkSubject({ settings, subject });
      const read = parseConventionalSubject(subject);

      // Then - it passes, and the changelog finds every part
      expect(isGitmoji(emoji)).toBe(true);
      expect(problems).toEqual([]);

      expect(read).toEqual({
        gitmoji: emoji,
        isBreaking: true,
        scope: "web/v2.1",
      });
    }
  );

  test.each(UNREADABLE_EMOJIS.map((emoji) => ({ description: emoji })))(
    "takes no setting of '$description'",
    ({ description: emoji }) => {
      // Given - a string the changelog doesn't read as a gitmoji
      const { gitmoji } = parseConventionalSubject(
        `feat(api): ${emoji} add it`
      );

      // When - checking whether a setting may hold it
      const isAllowed = isGitmoji(emoji);

      // Then - neither takes it
      expect(gitmoji).toBeUndefined();
      expect(isAllowed).toBe(false);
    }
  );

  test("passes the version PR's own titles", () => {
    // Given - the titles version-or-release writes by default
    const titles = [
      ...readRepoFile("actions/version-or-release/action.yml").matchAll(
        VERSION_TITLE
      ),
    ].map(({ groups }) => groups?.title ?? "");

    // When - checking each
    const problems = titles.flatMap((subject) =>
      checkSubject({ settings: readCommitSettings(ROOT), subject })
    );

    // Then - both pass, the commit's and the PR's
    expect(titles).toHaveLength(2);
    expect(problems).toEqual([]);
  });

  test("lists a scope for every package, action and workflow", () => {
    // Given - jj-kit's folders, by the name AGENTS.md gives a scope
    const folders = ["actions", "packages", "workflows"].flatMap((parent) =>
      readdirSync(path.join(ROOT, parent)).map((name) =>
        parent === "actions" && name === "lib" ? "actions-lib" : name
      )
    );

    // When - reading jj-kit's own scopes
    const { scopes = [] } = readCommitSettings(ROOT);

    // Then - none is missing, and the list is sorted
    expect(folders.filter((name) => !scopes.includes(name))).toEqual([]);
    expect(scopes).toEqual(scopes.toSorted());
  });
});
