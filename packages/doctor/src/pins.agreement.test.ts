import { PINNED_USES } from "@jjloneman/jj-kit-eslint-plugin";
import { Linter } from "eslint";
import ymlPlugin from "eslint-plugin-yml";
import { describe, expect, test } from "vitest";

import { NEW_SHA as SHA, workflow } from "../test/fixture.ts";
import { findPins } from "./pins.ts";
import { parseUses } from "./uses.ts";

/*
 * Reads one set of kit pins with the command and with `jj-kit/pinned-uses`, so
 * neither can drift from the other.
 *
 * - The command says a pin can be updated exactly when the rule passes it,
 *   since both follow the kit's Renovate preset, except where a case says why
 *   they differ.
 */

/** One way to write a kit pin, and what each reader says of it. */
type Fixture = {
  /** Names the form, for the test's title. */
  description: string;

  /** Whether the command says Renovate can update it. */
  isUpdatable: boolean;

  /** Why the rule says otherwise, where it's meant to. */
  reason?: string;

  /** The step's `uses:` value and comment. */
  uses: string;

  /** The version the command reads. */
  version: null | string;
};

/** A pin of the kit's `setup`, without its comment. */
const PIN = `jjloneman/jj-kit/actions/setup@${SHA}`;

/** Lints with the rule alone. */
const LINTER = new Linter({ configType: "flat" });

/** A config that turns on the rule alone, for YAML. */
const CONFIG: Linter.Config[] = [
  {
    files: ["**/*.yml"],
    language: "yml/yaml",
    plugins: {
      "jj-kit": { rules: { "pinned-uses": PINNED_USES } },
      yml: ymlPlugin,
    },
    rules: { "jj-kit/pinned-uses": "error" },
  },
];

/** The kit pins both read. */
const FIXTURES: Fixture[] = [
  {
    description: "the kit's own form",
    isUpdatable: true,
    uses: `${PIN} # setup@0.2.0`,
    version: "0.2.0",
  },
  {
    description: "a quoted pin",
    isUpdatable: true,
    uses: `"${PIN}" # setup@0.2.0`,
    version: "0.2.0",
  },
  {
    description: "no comment",
    isUpdatable: false,
    uses: PIN,
    version: "0.2.0",
  },
  {
    description: "a comment in another form",
    isUpdatable: false,
    uses: `${PIN} # v0.2.0`,
    version: "0.2.0",
  },
  {
    description: "a comment naming another action",
    isUpdatable: false,
    uses: `${PIN} # pack-release@0.1.0`,
    version: "0.2.0",
  },
  {
    description: "a prerelease",
    isUpdatable: true,
    reason: "the rule wants an exact release, and the preset doesn't",
    uses: `${PIN} # setup@0.3.0-beta.1`,
    version: "0.2.0",
  },
  {
    description: "words after the version",
    isUpdatable: true,
    reason: "the rule wants the version alone, and the preset doesn't",
    uses: `${PIN} # setup@0.2.0 keep`,
    version: "0.2.0",
  },
  {
    description: "another letter case",
    isUpdatable: false,
    uses: `JJLoneman/jj-kit/actions/setup@${SHA} # setup@0.2.0`,
    version: "0.2.0",
  },
  {
    description: "an anchored value",
    isUpdatable: false,
    uses: `&pin ${PIN} # setup@0.2.0`,
    version: "0.2.0",
  },
  {
    description: "a branch",
    isUpdatable: false,
    uses: "jjloneman/jj-kit/actions/setup@main",
    version: null,
  },
  {
    description: "the release's tag",
    isUpdatable: false,
    uses: "jjloneman/jj-kit/actions/setup@setup@0.2.0",
    version: "0.2.0",
  },
];

describe("findPins and jj-kit/pinned-uses", () => {
  test.each(FIXTURES)(
    "agree on $description",
    ({ isUpdatable, reason, uses, version }) => {
      // Given - a workflow with the one pin
      const text = workflow(uses);
      const file = ".github/workflows/x.yml";

      // When - the command and the rule each read it
      const pins = findPins({
        piece: {
          anchor: "setup",
          findReason: () => undefined,
          kind: "action",
          name: "setup",
        },
        released: new Map([["setup", new Map([["0.2.0", SHA]])]]),
        uses: parseUses({ file, text }) as Exclude<
          ReturnType<typeof parseUses>,
          string
        >,
      });

      const problems = LINTER.verify(text, CONFIG, file);

      // Then - they say the same, unless the case says why not
      expect(pins).toMatchObject([{ updatable: isUpdatable, version }]);

      expect(problems.length === 0).toBe(
        reason === undefined ? isUpdatable : !isUpdatable
      );
    }
  );
});
