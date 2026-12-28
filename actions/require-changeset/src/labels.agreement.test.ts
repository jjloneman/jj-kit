/*
 * Holds the label check to the changelog formatter it guards.
 *
 * - `labels.ts` copies the formatter's gitmoji pattern rather than import it,
 *   so the two could drift apart unnoticed.
 *
 * - Each test runs one corpus through both and fails where they disagree.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

import {
  formatReleaseLine,
  parseConventionalSubject,
} from "../../../packages/changesets-changelog/src/index.ts";
import { findLabel } from "./labels.ts";

/** The repo's root, three folders above this one. */
const ROOT = path.resolve(import.meta.dirname, "../../..");

/** A row of AGENTS.md's commit table: a type in backticks, then a gitmoji. */
const TABLE_ROW = /^\| `\w+`\s+\| (?<gitmoji>\S+)\s+\|/gmu;

/** Every gitmoji in AGENTS.md's commit table. */
const TABLE_GITMOJI = [
  ...readFileSync(path.join(ROOT, "AGENTS.md"), "utf8").matchAll(TABLE_ROW),
].map((match) => match.groups?.gitmoji ?? "");

/** The rows of AGENTS.md's commit table, counted on 2026-12-25. */
const COMMIT_TABLE_ROWS = 13;

/** Gitmoji the table doesn't hold, in each shape the pattern allows. */
const OTHER_GITMOJI = ["🐞", "👍🏽", "🧑‍💻", "❤️", "🏳️‍🌈", "™"];

/** What a commit subject can open a line with, besides a gitmoji. */
const PREFIXES = [
  { label: "**widgets:**", subject: "feat(widgets): add a flag" },
  { label: "**Breaking:**", subject: "feat!: drop a flag" },
  { label: "**my\\_scope:**", subject: "fix(my_scope): mend a flag" },
  { label: "**\\*:**", subject: "fix(*): mend a flag" },
];

/** A bold label as the formatter writes one, with its colon inside. */
const BOLD_LABEL = /\*\*[^*]+:\*\*/gu;

/** Summaries that open with no label. */
const PLAIN_SUMMARIES = [
  "Adds a flag.",
  "`--okf` names the command.",
  "**Removed** the old flag.",
  "Update `eslint` and `prettier`.",
];

describe("the label check and the changelog formatter", () => {
  test("AGENTS.md's commit table still lists its gitmoji", () => {
    // Given - the table, read by this file's pattern.

    // When - its rows are counted.
    const count = TABLE_GITMOJI.length;

    // Then - none was lost to a change in the table's layout.
    expect(count).toBeGreaterThanOrEqual(COMMIT_TABLE_ROWS);
  });

  test.each(
    [...TABLE_GITMOJI, ...OTHER_GITMOJI].map((gitmoji) => ({
      description: gitmoji,
    }))
  )("both read $description as a gitmoji", ({ description: gitmoji }) => {
    // Given - a subject and a summary that open with the same gitmoji.
    const subject = `feat(widgets): ${gitmoji} add a flag`;
    const summary = `${gitmoji} Adds a flag.`;

    // When - the formatter reads the subject and the check the summary.
    const { gitmoji: read } = parseConventionalSubject(subject);
    const label = findLabel(summary);

    // Then - both find the whole gitmoji.
    expect(read).toBe(gitmoji);
    expect(label).toBe(gitmoji);
  });

  test.each(
    ["add", "a", "1", "#", "*", "🇳🇱", "1️⃣"].map((word) => ({
      description: word,
    }))
  )("neither reads $description as a gitmoji", ({ description: word }) => {
    // Given - a subject and a summary that open with the same word.
    const subject = `feat(widgets): ${word} add a flag`;
    const summary = `${word} Adds a flag.`;

    // When - the formatter reads the subject and the check the summary.
    const { gitmoji } = parseConventionalSubject(subject);
    const label = findLabel(summary);

    // Then - neither finds one.
    expect(gitmoji).toBeUndefined();
    expect(label).toBeUndefined();
  });

  test.each(
    [...TABLE_GITMOJI, ""].flatMap((gitmoji) =>
      PREFIXES.map(({ label, subject }) => ({
        description: subject.replace(
          ": ",
          gitmoji === "" ? ": " : `: ${gitmoji} `
        ),
        gitmoji,
        label,
      }))
    )
  )(
    "the check fails what the formatter writes for $description",
    ({ description: subject, gitmoji, label }) => {
      // Given - the line the formatter builds for a plain summary.
      const line = formatReleaseLine({
        changeset: { summary: "Adds a flag." },
        lookup: { status: "found", subject },
      });

      // When - its text is pasted into a summary, as a hand-written label is.
      const found = findLabel(line.slice("- ".length));

      // Then - the check finds all the formatter wrote ahead of the summary.
      expect(found).toBe(gitmoji === "" ? label : `${gitmoji} ${label}`);
      expect(line).toBe(`- ${found ?? ""} Adds a flag.`);
    }
  );

  test.each(PLAIN_SUMMARIES.map((summary) => ({ description: summary })))(
    "the check passes $description",
    ({ description: summary }) => {
      // Given - a summary with no label, and a subject with every part.
      const subject = "feat(widgets)!: ✨ add a flag";

      // When - the check reads it and the formatter builds its line.
      const label = findLabel(summary);

      const line = formatReleaseLine({
        changeset: { summary },
        lookup: { status: "found", subject },
      });

      // Then - it passes, and the line holds each part once.
      expect(label).toBeUndefined();
      expect(line.match(/✨/gu)).toStrictEqual(["✨"]);

      expect(line.match(BOLD_LABEL)).toStrictEqual([
        "**widgets:**",
        "**Breaking:**",
      ]);
    }
  );
});
