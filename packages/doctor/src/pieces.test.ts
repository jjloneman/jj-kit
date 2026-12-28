import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { parse } from "yaml";

import { GATES } from "./gates.ts";
import { HOOKS } from "./hooks.ts";
import { IGNORE_RULES } from "./ignore-rules.ts";
import { DOCS_URL, PIECES } from "./pieces.ts";

/** jj-kit's root, which holds every piece. */
const ROOT = path.join(import.meta.dirname, "../../..");

/** The folders that hold a package of the kit's but no piece to adopt. */
const NOT_PIECES = ["actions/lib", "packages/doctor"];

/** What each piece's kind is named after. */
const KINDS = { actions: "action", packages: "package", workflows: "workflow" };

/**
 * Turns a heading into its anchor on GitHub, for the plain ones the setup
 * guide's sections have.
 *
 * @param heading - The heading, without its `#` marks.
 * @returns The anchor.
 */
function toAnchor(heading: string): string {
  return heading
    .toLowerCase()
    .replaceAll(/[^\w -]/gu, "")
    .replaceAll(" ", "-");
}

describe("PIECES", () => {
  test("has a row for every package, action and workflow in jj-kit", () => {
    // Given - every folder that holds one, by its own `package.json`
    const expected = globSync("{actions,packages,workflows}/*/package.json", {
      cwd: ROOT,
    })
      .filter((file) => !NOT_PIECES.includes(path.dirname(file)))
      .map((file) => {
        const { name } = JSON.parse(
          readFileSync(path.join(ROOT, file), "utf8")
        ) as { name: string };

        const [folder] = file.split(path.sep);

        return `${KINDS[folder as keyof typeof KINDS]} ${name}`;
      });

    // When - the table is listed the same way
    const actual = PIECES.map(({ kind, name }) => `${kind} ${name}`);

    // Then - neither has one the other lacks
    expect(actual.toSorted()).toEqual(expected.toSorted());
  });

  test("asks for the TypeScript release line jj-kit itself is built on", () => {
    // Given - the catalog's version, which the kit's peer ranges follow
    const { catalog } = parse(
      readFileSync(path.join(ROOT, "pnpm-workspace.yaml"), "utf8")
    ) as { catalog: { typescript: string } };

    // When - each row's TypeScript is listed
    const asked = PIECES.flatMap(({ peers = [] }) => peers).filter((peer) =>
      peer.startsWith("typescript")
    );

    // Then - each is that version's major and minor
    const line = catalog.typescript.split(".").slice(0, 2).join(".");

    expect(new Set(asked)).toEqual(new Set([`typescript@${line}.x`]));
  });

  test("links each row, and each note, to a real section of the setup guide", () => {
    // Given - the guide's headings, as GitHub's anchors
    const file = DOCS_URL.split("/blob/main/").at(-1) ?? "";

    const anchors = [
      ...readFileSync(path.join(ROOT, file), "utf8").matchAll(
        /^#+ (?<heading>.+)$/gmu
      ),
    ].map(({ groups }) => toAnchor(groups?.heading ?? ""));

    // When - the anchors the command prints are listed
    const linked = [
      "actions",
      "dependency-moratorium",
      ...PIECES.map(({ anchor }) => anchor),
    ];

    // Then - each is one of the guide's
    expect(linked.filter((anchor) => !anchors.includes(anchor))).toEqual([]);
  });

  test.each([
    { description: "docs/references/consuming.md" },
    { description: "packages/doctor/README.md" },
  ])(
    "names real pieces, rules, gates and hooks in the skip list $description shows",
    ({ description: file }) => {
      // Given - each JSON example in the doc that holds a skip list
      const lists = [
        ...readFileSync(path.join(ROOT, file), "utf8").matchAll(
          /```json\n(?<json>.*?)```/gsu
        ),
      ]
        .map(({ groups }) => groups?.json ?? "")
        .filter((json) => json.includes('"skip"'))
        .map((json) => JSON.parse(json) as { "jj-kit"?: { skip?: object } })
        .flatMap((example) => example["jj-kit"]?.skip ?? []);

      // When - their keys are listed
      const keys = lists.flatMap((list) => Object.keys(list));

      // Then - the doc has one, and each key is a piece's name, a rule, a gate
      // or a hook
      const names = [...PIECES, ...IGNORE_RULES, ...GATES, ...HOOKS].map(
        ({ name }) => name
      );

      expect(keys).not.toEqual([]);
      expect(keys.filter((key) => !names.includes(key))).toEqual([]);
    }
  );
});
