import { Linter } from "eslint";
import ymlPlugin from "eslint-plugin-yml";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { PINNED_USES } from "./pinned-uses.ts";

/*
 * Runs `jj-kit/pinned-uses` and `check-action-pins.sh` over one set of `uses:`
 * forms, so neither can drift from the other.
 *
 * - The rule checks a pin's form and the script its SHA, but both decide which
 *   `uses:` values are pins, and a value one accepts and the other rejects is
 *   a gap in one of them.
 *
 * - The script runs whole, through its own shebang, in a scratch git repo per
 *   fixture, with a fake `gh` first on `PATH`, so it runs offline.
 *
 * - It needs the real mikefarah `yq` v4 and bash 4 or later, as CI's runner
 *   has; a missing one fails the test rather than skipping it.
 */

/** One `uses:` form, and what each check should say about it. */
type Fixture = {
  /** Names the form, for the test's title. */
  description: string;

  /** Text the script's stderr must hold, such as the form its error names. */
  error?: string;

  /** The file's path in the repo, `.github/workflows/x.yml` by default. */
  file?: string;

  /**
   * Whether the repo tracks `.github/workflows/actions.lock`, and the rule
   * runs with `lockfile` on for the workflows, as jj-kit's root config sets.
   */
  locked?: boolean;

  /**
   * The arguments the script passes `gh` for each lookup, `LOOKUP`, for `a/b`
   * at `v1.2.3`, by default.
   */
  lookup?: string;

  /** How many pins the script looks up, each by `lookup`. */
  lookups: number;

  /** What both checks say, or the rule alone where `script` is set. */
  rejects: Verdict;

  /** What the script says instead, where the two are meant to differ. */
  script?: {
    /** Why the difference is safe. */
    reason: string;

    /** What the script says. */
    rejects: Verdict;
  };

  /** The file's text. */
  yaml: string;
};

/**
 * What a check says about one fixture: `unparsed` when it refuses the file as
 * YAML, or else the lines it rejects a `uses:` on, sorted, and empty when it
 * accepts every one.
 */
type Verdict = "unparsed" | number[];

/** The one SHA the fixtures pin, which the fake `gh` names as `v1.2.3`'s. */
const SHA = "0123456789abcdef0123456789abcdef01234567";

/** Another SHA, which isn't `v1.2.3`'s. */
const OTHER_SHA = "89abcdef0123456789abcdef0123456789abcdef";

/** A pin the script reads, without its tag comment. */
const PIN = `a/b@${SHA}`;

/** What the script passes `gh` before each lookup's path. */
const LOOKUP_PREFIX = "api -H Accept: application/vnd.github.sha";

/** The arguments the script passes `gh` to look up `PIN`'s tag. */
const LOOKUP = `${LOOKUP_PREFIX} repos/a/b/commits/v1.2.3`;

/** A pin of one of jj-kit's own actions, without its tag comment. */
const KIT_PIN = `jjloneman/jj-kit/actions/setup@${SHA}`;

/** The arguments the script passes `gh` to look up `KIT_PIN`'s own tag. */
const KIT_LOOKUP = `${LOOKUP_PREFIX} repos/jjloneman/jj-kit/commits/setup@1.2.3`;

/** The form the script's error names for a kit pin it can't read. */
const KIT_ERROR = "jjloneman/jj-kit/actions/<name>@<sha> # <name>@<x.y.z>";

/** A pin of one of jj-kit's own reusable workflows, without its tag. */
const KIT_WORKFLOW_PIN = `jjloneman/jj-kit/.github/workflows/scorecard.yml@${SHA}`;

/** The arguments the script passes `gh` for `KIT_WORKFLOW_PIN`'s own tag. */
const KIT_WORKFLOW_LOOKUP = `${LOOKUP_PREFIX} repos/jjloneman/jj-kit/commits/scorecard@1.2.3`;

/** The form the same error names for a kit reusable workflow. */
const KIT_WORKFLOW_ERROR =
  "jjloneman/jj-kit/.github/workflows/<name>.yml@<sha> # <name>@<x.y.z>";

/**
 * Why the script passes a third-party pin the rule rejects for how it's
 * written, which Renovate's github-actions manager reads one line at a time.
 */
const MANAGER_REASON =
  "how a pin is written is the rule's, as for kit pins; yq reads the parsed " +
  "value, and its line drifts after a U+2028 in a string";

/** The script, from this file's package. */
const SCRIPT = path.join(
  import.meta.dirname,
  "../../../.github/scripts/check-action-pins.sh"
);

/** The fake `gh`, which logs its arguments and prints `SHA`. */
const FAKE_GH = `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$GH_LOG"
echo ${SHA}
`;

/** The fake `gh`'s file mode, octal: written by its owner, run by all. */
const EXECUTABLE_MODE = 0o755;

/** How many hex digits a `sha256` image digest has. */
const SHA256_HEX_LENGTH = 64;

/** A fabricated `sha256` image digest. */
const DIGEST = `sha256:${"a".repeat(SHA256_HEX_LENGTH)}`;

/** An image pinned by tag and a fabricated digest. */
const IMAGE = `docker://alpine:3.20@${DIGEST}`;

/** Why the script passes an image the rule rejects for its form. */
const IMAGE_REASON = "the script skips images, whose form is the rule's";

/** Why the script passes an image the rule rejects for its name or tag. */
const IMAGE_NAME_REASON =
  "the script skips images, whose name and tag are the rule's";

/** The first major version of bash with `mapfile`, which the script uses. */
const MIN_BASH_MAJOR = 4;

/** Where a step's value on the next line starts, two past its keys. */
const VALUE_INDENT = " ".repeat(10);

/** Where a step's other keys start, under its first. */
const KEY_INDENT = " ".repeat(8);

/** Runs a command and resolves with its output. */
const EXEC_FILE = promisify(execFile);

/** Lints the fixtures with the rule alone. */
const LINTER = new Linter({ configType: "flat" });

/** A config that turns on the rule alone, for YAML. */
const LINT_CONFIG: Linter.Config[] = [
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

/** The same, with `lockfile` on for the workflows, as jj-kit's root sets. */
const LOCKED_LINT_CONFIG: Linter.Config[] = [
  ...LINT_CONFIG,
  {
    files: [".github/workflows/*.{yml,yaml}"],
    rules: { "jj-kit/pinned-uses": ["error", { lockfile: true }] },
  },
];

/** Where a fixture goes when it names no file. */
const WORKFLOW_FILE = ".github/workflows/x.yml";

/** The lockfile the script looks for. */
const LOCKFILE = ".github/workflows/actions.lock";

/**
 * Builds a one-job workflow that calls a reusable workflow, with `uses` at
 * the job's level, on line 5, the one place GitHub accepts it.
 *
 * @param uses - the job's `uses:` line, without its indent.
 * @returns the workflow's YAML.
 */
function callerJob(uses: string): string {
  return ["name: x", "on: push", "jobs:", "  a:", `    ${uses}`, ""].join("\n");
}

/**
 * Builds a one-job workflow whose one step, on line 7, is `step`.
 *
 * @param step - the step's text after `- `, with its own continuation lines.
 * @returns the workflow's YAML.
 */
function workflow(step: string): string {
  return [
    "name: x",
    "on: push",
    "jobs:",
    "  a:",
    "    runs-on: ubuntu-latest",
    "    steps:",
    `      - ${step}`,
    "",
  ].join("\n");
}

/** The `uses:` forms both checks read, and what each should say. */
const FIXTURES: Fixture[] = [
  {
    description: "a SHA pin with its tag",
    lookups: 1,
    rejects: [],
    yaml: workflow(`uses: ${PIN} # v1.2.3`),
  },
  {
    description: "a tab before the tag comment",
    lookups: 1,
    rejects: [7],
    script: { reason: MANAGER_REASON, rejects: [] },
    yaml: workflow(`uses: ${PIN}\t# v1.2.3`),
  },
  {
    description: "a path inside the action's repo",
    lookups: 1,
    rejects: [],
    yaml: workflow(`uses: a/b/c/d@${SHA} # v1.2.3`),
  },
  {
    description: "a reusable workflow",
    lookups: 1,
    rejects: [],
    yaml: workflow(`uses: a/b/.github/workflows/c.yml@${SHA} # v1.2.3`),
  },
  {
    description: "a double-quoted pin",
    lookups: 1,
    rejects: [],
    yaml: workflow(`uses: "${PIN}" # v1.2.3`),
  },
  {
    description: "a single-quoted pin",
    lookups: 1,
    rejects: [],
    yaml: workflow(`uses: '${PIN}' # v1.2.3`),
  },
  {
    description: "a double-quoted pin split by an escaped line break",
    lookups: 1,
    rejects: [7],
    script: { reason: MANAGER_REASON, rejects: [] },
    yaml: workflow(`uses: "a/b@\\\n${VALUE_INDENT}${SHA}" # v1.2.3`),
  },
  {
    description: "a double-quoted pin with an escaped @",
    lookups: 1,
    rejects: [7],
    script: { reason: MANAGER_REASON, rejects: [] },
    yaml: workflow(`uses: "a/b\\x40${SHA}" # v1.2.3`),
  },
  {
    description: "a quoted key",
    lookups: 1,
    rejects: [7],
    script: { reason: MANAGER_REASON, rejects: [] },
    yaml: workflow(`"uses": ${PIN} # v1.2.3`),
  },
  {
    description: "a tagged key",
    lookups: 1,
    rejects: [7],
    script: { reason: MANAGER_REASON, rejects: [] },
    yaml: workflow(`!!str uses: ${PIN} # v1.2.3`),
  },
  {
    description: "an anchored key",
    lookups: 1,
    rejects: [7],
    script: { reason: MANAGER_REASON, rejects: [] },
    yaml: workflow(`&k uses: ${PIN} # v1.2.3`),
  },
  {
    description: "a tagged value",
    lookups: 1,
    rejects: [7],
    script: { reason: MANAGER_REASON, rejects: [] },
    yaml: workflow(`uses: !!str ${PIN} # v1.2.3`),
  },
  {
    description: "an anchored value",
    lookups: 1,
    rejects: [7],
    script: { reason: MANAGER_REASON, rejects: [] },
    yaml: workflow(`uses: &v ${PIN} # v1.2.3`),
  },
  {
    description: "a value on the next line",
    lookups: 1,
    rejects: [8],
    script: { reason: MANAGER_REASON, rejects: [] },
    yaml: workflow(`uses:\n${VALUE_INDENT}${PIN} # v1.2.3`),
  },
  {
    description: "an anchor alone on the key's line",
    lookups: 1,
    rejects: [8],
    script: { reason: MANAGER_REASON, rejects: [] },
    yaml: workflow(`uses: &v\n${VALUE_INDENT}${PIN} # v1.2.3`),
  },
  {
    description: "a flow mapping with the tag inside it",
    lookups: 1,
    rejects: [7],
    script: { reason: MANAGER_REASON, rejects: [] },
    yaml: workflow(`{uses: ${PIN} # v1.2.3\n${KEY_INDENT}}`),
  },
  {
    description: "a flow mapping split across lines",
    lookups: 1,
    rejects: [],
    yaml: workflow(`{\n${VALUE_INDENT}uses: ${PIN} # v1.2.3\n${KEY_INDENT}}`),
  },
  {
    description: "CRLF line endings",
    lookups: 1,
    rejects: [],
    yaml: workflow(`uses: ${PIN} # v1.2.3`).replaceAll("\n", "\r\n"),
  },
  {
    description: "a byte order mark",
    lookups: 1,
    rejects: [],
    yaml: `\uFEFF${workflow(`uses: ${PIN} # v1.2.3`)}`,
  },
  ...[
    ["a single-quoted key", `'uses': ${PIN} # v1.2.3`],
    ["a space then a tab before the tag comment", `uses: ${PIN} \t# v1.2.3`],
  ].map(([form = "", step = ""]) => ({
    description: `${form}, which the manager skips`,
    lookups: 1,
    rejects: [7],
    script: { reason: MANAGER_REASON, rejects: [] },
    yaml: workflow(step),
  })),
  {
    description: "an explicit key, which the manager skips",
    lookups: 1,
    rejects: [8],
    script: { reason: MANAGER_REASON, rejects: [] },
    yaml: workflow(`? uses\n${KEY_INDENT}: ${PIN} # v1.2.3`),
  },
  {
    description: "an exact tag behind a flow mapping's brace, locked",
    locked: true,
    lookups: 0,
    rejects: [8],
    script: { reason: MANAGER_REASON, rejects: [] },
    yaml: workflow(`{\n${VALUE_INDENT}uses: a/b@v1.2.3 }`),
  },
  {
    description: "a list at the line's start, which the manager skips",
    lookups: 1,
    rejects: [1],
    script: { reason: MANAGER_REASON, rejects: [] },
    yaml: `- uses: ${PIN} # v1.2.3\n`,
  },
  {
    description: "a tab then a space before the tag comment",
    lookups: 1,
    rejects: [],
    yaml: workflow(`uses: ${PIN}\t # v1.2.3`),
  },
  ...[
    ["a tagged value", "uses: !!str a/b@v1.2.3"],
    ["a tab before a comment", "uses: a/b@v1.2.3\t# note"],
  ].map(([form = "", step = ""]) => ({
    description: `an exact tag behind ${form} in a locked workflow`,
    locked: true,
    lookups: 0,
    rejects: [7],
    script: { reason: MANAGER_REASON, rejects: [] },
    yaml: workflow(step),
  })),
  {
    description: "a merge key over a pinned anchor",
    lookups: 1,
    rejects: [],
    yaml: `base: &b\n  uses: ${PIN} # v1.2.3\njob:\n  <<: *b\n`,
  },
  {
    description: "a top-level uses:",
    lookups: 1,
    rejects: [1],
    script: { reason: MANAGER_REASON, rejects: [] },
    yaml: `uses: ${PIN} # v1.2.3\n`,
  },
  {
    description: "a key that only looks like uses:",
    lookups: 0,
    rejects: [],
    yaml: workflow("Uses: a/b@v1"),
  },
  {
    description: "text inside a run: block",
    lookups: 0,
    rejects: [],
    yaml: workflow(`run: |\n${VALUE_INDENT}uses: a/b@v1`),
  },
  {
    description: "a local path",
    lookups: 0,
    rejects: [],
    yaml: workflow("uses: ./actions/setup"),
  },
  {
    description: "a local path through a dot folder",
    lookups: 0,
    rejects: [],
    yaml: workflow("uses: ./.github/workflows/ci.yml"),
  },
  {
    description: "a path from the running commit",
    lookups: 0,
    rejects: [],
    yaml: workflow("uses: $/actions/setup"),
  },
  {
    description: "a quoted path from the running commit",
    lookups: 0,
    rejects: [],
    yaml: workflow('uses: "$/actions/setup"'),
  },
  ...[
    ["a bare $/", "uses: $/"],
    ["a $/ path that climbs out", "uses: $/../x"],
    ["a $/ path with a space", 'uses: "$/a b"'],
    ["a $/ path with a ref", "uses: $/a@v1.2.3"],
  ].map(([description = "", step = ""]) => ({
    description,
    lookups: 0,
    rejects: [7],
    script: {
      reason: "the script skips $/ paths, whose form is the rule's",
      rejects: [],
    },
    yaml: workflow(step),
  })),
  {
    description: "an exact tag in a locked workflow",
    locked: true,
    lookups: 0,
    rejects: [],
    yaml: workflow("uses: a/b@v1.2.3"),
  },
  {
    description: "a prefixed exact tag in a locked workflow",
    locked: true,
    lookups: 0,
    rejects: [],
    yaml: workflow("uses: a/b/c@verify/v1.2.3"),
  },
  {
    description: "a quoted exact tag in a locked workflow",
    locked: true,
    lookups: 0,
    rejects: [],
    yaml: workflow('uses: "a/b@v1.2.3"'),
  },
  ...[
    ["a folded block scalar", ">-"],
    ["a literal block scalar", "|-"],
  ].map(([form = "", header = ""]) => ({
    description: `an exact tag as ${form} in a locked workflow`,
    locked: true,
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: ${header}\n${VALUE_INDENT}a/b@v1.2.3`),
  })),
  {
    description: "a SHA pin with its tag in a locked workflow",
    locked: true,
    lookups: 1,
    rejects: [],
    yaml: workflow(`uses: ${PIN} # v1.2.3`),
  },
  {
    description: "a path from the running commit in a locked workflow",
    locked: true,
    lookups: 0,
    rejects: [],
    yaml: workflow("uses: $/actions/setup"),
  },
  ...[
    ["a major tag", "a/b@v1"],
    ["a branch", "a/b@main"],
    ["a prerelease tag", "a/b@v1.2.3-rc.1"],
    ["a tag without its v", "a/b@1.2.3"],
    ["a tag behind two prefixes", "a/b@x/y/v1.2.3"],
    ["a tag behind a .. prefix", "a/b@../v1.2.3"],
    ["a .. path segment", "a/b/../c@v1.2.3"],
    ["a reusable workflow's tag", "a/b/.github/workflows/c.yml@v1.2.3"],
    ["a SHA pin with no tag", PIN],
  ].map(([form = "", uses = ""]) => ({
    description: `${form} in a locked workflow`,
    locked: true,
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: ${uses}`),
  })),
  {
    description: "an exact tag in an action, with a locked workflow beside it",
    file: "actions/x/action.yml",
    locked: true,
    lookups: 0,
    rejects: [7],
    yaml: workflow("uses: a/b@v1.2.3"),
  },
  {
    description: "an exact tag in a workflow's subfolder, with a lockfile",
    file: ".github/workflows/x/y.yml",
    locked: true,
    lookups: 0,
    rejects: [7],
    yaml: workflow("uses: a/b@v1.2.3"),
  },
  {
    description: "a kit action's SHA pin with its own tag",
    lookup: KIT_LOOKUP,
    lookups: 1,
    rejects: [],
    yaml: workflow(`uses: ${KIT_PIN} # setup@1.2.3`),
  },
  {
    description: "a quoted kit pin, a tab before its tag and CRLF endings",
    lookup: KIT_LOOKUP,
    lookups: 1,
    rejects: [],
    yaml: workflow(`uses: "${KIT_PIN}"\t# setup@1.2.3`).replaceAll(
      "\n",
      "\r\n"
    ),
  },
  {
    description: "a kit pin with its own tag in an action",
    file: "actions/x/action.yml",
    lookup: KIT_LOOKUP,
    lookups: 1,
    rejects: [],
    yaml: workflow(`uses: ${KIT_PIN} # setup@1.2.3`),
  },
  {
    description: "a kit pin with its own tag in a locked workflow",
    locked: true,
    lookup: KIT_LOOKUP,
    lookups: 1,
    rejects: [],
    yaml: workflow(`uses: ${KIT_PIN} # setup@1.2.3`),
  },
  ...[
    ["a tagged key", `!!str uses: ${KIT_PIN} # setup@1.2.3`],
    ["an anchored key", `&k uses: ${KIT_PIN} # setup@1.2.3`],
    ["a flow mapping", `{uses: ${KIT_PIN} # setup@1.2.3\n${KEY_INDENT}}`],
  ].map(([form = "", step = ""]) => ({
    description: `a kit pin behind ${form}, which the preset reads`,
    lookup: KIT_LOOKUP,
    lookups: 1,
    rejects: [],
    yaml: workflow(step),
  })),
  ...[
    ["a quoted key", `"uses": ${KIT_PIN}`],
    ["a tagged value", `uses: !!str ${KIT_PIN}`],
    ["an anchored value", `uses: &v ${KIT_PIN}`],
    ["an escaped @", `uses: "jjloneman/jj-kit/actions/setup\\x40${SHA}"`],
    [
      "an escaped line break",
      `uses: "jjloneman/jj-kit/actions/setup@\\\n${VALUE_INDENT}${SHA}"`,
    ],
  ].map(([form = "", step = ""]) => ({
    description: `a kit pin behind ${form}, which the preset skips`,
    lookup: KIT_LOOKUP,
    lookups: 1,
    rejects: [7],
    script: {
      reason:
        "how a kit pin is written is the rule's, as for $/ paths; yq reads " +
        "the parsed value, and its line drifts after a U+2028 in a string",
      rejects: [],
    },
    yaml: workflow(`${step} # setup@1.2.3`),
  })),
  {
    description: "a kit pin on the line after uses:, which the preset skips",
    lookup: KIT_LOOKUP,
    lookups: 1,
    rejects: [8],
    script: {
      reason: "how a kit pin is written is the rule's, as above",
      rejects: [],
    },
    yaml: workflow(`uses:\n${VALUE_INDENT}${KIT_PIN} # setup@1.2.3`),
  },
  {
    description: "a kit pin with a folded value",
    error: KIT_ERROR,
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: >-\n${VALUE_INDENT}${KIT_PIN} # setup@1.2.3`),
  },
  {
    description: "a kit action's exact tag in a locked workflow",
    error: KIT_ERROR,
    locked: true,
    lookups: 0,
    rejects: [7],
    yaml: workflow("uses: jjloneman/jj-kit/actions/setup@v1.2.3"),
  },
  ...[
    ["no comment", KIT_PIN],
    ["a vX.Y.Z tag", `${KIT_PIN} # v1.2.3`],
    ["the repo's root", `jjloneman/jj-kit@${SHA} # v1.2.3`],
    ["the root in another case", `JJLONEMAN/JJ-KIT@${SHA} # v1.2.3`],
    [
      "a reusable workflow in the kit",
      `jjloneman/jj-kit/.github/workflows/x.yml@${SHA} # v1.2.3`,
    ],
    ["another action's tag", `${KIT_PIN} # pack-release@1.2.3`],
    ["a name that only starts the same", `${KIT_PIN} # set@1.2.3`],
    ["a short version", `${KIT_PIN} # setup@1`],
    ["a version with a v", `${KIT_PIN} # setup@v1.2.3`],
    ["a prerelease", `${KIT_PIN} # setup@1.2.3-rc.1`],
    ["text after its tag", `${KIT_PIN} # setup@1.2.3 and more`],
    ["no space after the #", `${KIT_PIN} #setup@1.2.3`],
    ["two spaces after the #", `${KIT_PIN} #  setup@1.2.3`],
    ["its tag on the next line", `${KIT_PIN}\n${VALUE_INDENT}# setup@1.2.3`],
    ["a branch for a ref", "jjloneman/jj-kit/actions/setup@main # setup@1.2.3"],
    [
      "a path nested under it",
      `jjloneman/jj-kit/actions/setup/x@${SHA} # x@1.2.3`,
    ],
    [
      "its action's name in another case",
      `jjloneman/jj-kit/actions/Setup@${SHA} # Setup@1.2.3`,
    ],
    [
      "its path in another case",
      `JJLONEMAN/JJ-KIT/ACTIONS/setup@${SHA} # setup@1.2.3`,
    ],
    ["another repo's pin", `${PIN} # b@1.2.3`],
  ].map(([form = "", uses = ""]) => ({
    description: `a kit pin form: ${form}`,
    error: /^jjloneman\/jj-kit[/@]/iu.test(uses) ? KIT_ERROR : "",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: ${uses}`),
  })),
  {
    description: "a kit pin with no comment in a locked workflow",
    error: KIT_ERROR,
    locked: true,
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: ${KIT_PIN}`),
  },
  ...[
    ["its own tag", `${KIT_WORKFLOW_PIN} # scorecard@1.2.3`, false],
    [
      "its own tag in a locked workflow",
      `${KIT_WORKFLOW_PIN} # scorecard@1.2.3`,
      true,
    ],
    [
      "a quoted value and a tab",
      `"${KIT_WORKFLOW_PIN}"\t# scorecard@1.2.3`,
      false,
    ],
    [
      "two spaces before the #",
      `${KIT_WORKFLOW_PIN}  # scorecard@1.2.3`,
      false,
    ],
  ].map(([form = "", uses = "", locked = false]) => ({
    description: `a kit reusable workflow's pin: ${String(form)}`,
    locked: Boolean(locked),
    lookup: KIT_WORKFLOW_LOOKUP,
    lookups: 1,
    rejects: [],
    yaml: callerJob(`uses: ${String(uses)}`),
  })),
  ...[
    ["another workflow's tag", `${KIT_WORKFLOW_PIN} # setup@1.2.3`],
    ["a vX.Y.Z tag", `${KIT_WORKFLOW_PIN} # v1.2.3`],
    ["no comment", KIT_WORKFLOW_PIN],
    [
      "a .yaml file",
      `jjloneman/jj-kit/.github/workflows/scorecard.yaml@${SHA} # scorecard@1.2.3`,
    ],
    [
      "a nested path",
      `jjloneman/jj-kit/.github/workflows/x/scorecard.yml@${SHA} # scorecard@1.2.3`,
    ],
    [
      "a .. segment",
      `jjloneman/jj-kit/.github/workflows/../scorecard.yml@${SHA} # scorecard@1.2.3`,
    ],
    [
      "its name in another case",
      `jjloneman/jj-kit/.github/workflows/Scorecard.yml@${SHA} # Scorecard@1.2.3`,
    ],
    [
      "a . in its name",
      `jjloneman/jj-kit/.github/workflows/a.b.yml@${SHA} # a.b@1.2.3`,
    ],
    ["an exact tag", "jjloneman/jj-kit/.github/workflows/scorecard.yml@v1.2.3"],
  ].map(([form = "", uses = ""]) => ({
    description: `a kit reusable workflow's pin form: ${form}`,
    error: KIT_WORKFLOW_ERROR,
    lookups: 0,
    rejects: [5],
    yaml: callerJob(`uses: ${uses}`),
  })),
  {
    description: "a kit reusable workflow's exact tag in a locked workflow",
    error: KIT_WORKFLOW_ERROR,
    locked: true,
    lookups: 0,
    rejects: [5],
    yaml: callerJob(
      "uses: jjloneman/jj-kit/.github/workflows/scorecard.yml@v1.2.3"
    ),
  },
  {
    description: "an image pinned by digest",
    lookups: 0,
    rejects: [],
    yaml: workflow(`uses: ${IMAGE}`),
  },
  {
    description: "a mapping value, such as an input named uses",
    lookups: 0,
    rejects: [],
    yaml: workflow(`uses:\n${VALUE_INDENT}description: x`),
  },
  {
    description: "a sequence value",
    lookups: 0,
    rejects: [],
    yaml: workflow(`uses: [${PIN}]`),
  },
  {
    description: "a tag",
    lookups: 0,
    rejects: [7],
    yaml: workflow("uses: a/b@v1.2.3"),
  },
  {
    description: "a short SHA",
    lookups: 0,
    rejects: [7],
    yaml: workflow("uses: a/b@0123456 # v1.2.3"),
  },
  {
    description: "an uppercase SHA",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: a/b@${SHA.toUpperCase()} # v1.2.3`),
  },
  {
    description: "no tag comment",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: ${PIN}`),
  },
  {
    description: "no space after the #",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: ${PIN} #v1.2.3`),
  },
  {
    description: "two spaces after the #",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: ${PIN} #  v1.2.3`),
  },
  {
    description: "a space after the tag",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: ${PIN} # v1.2.3 `),
  },
  {
    description: "text after the tag",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: ${PIN} # v1.2.3 pinned`),
  },
  {
    description: "a two-part tag",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: ${PIN} # v1.2`),
  },
  {
    description: "a tag without its v",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: ${PIN} # 1.2.3`),
  },
  {
    description: "a prerelease tag",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: ${PIN} # v1.2.3-rc.1`),
  },
  {
    description: "the tag comment on the line above",
    lookups: 0,
    rejects: [9],
    yaml: workflow(`name: x\n${KEY_INDENT}# v1.2.3\n${KEY_INDENT}uses: ${PIN}`),
  },
  {
    description: "the tag comment on the key's line, above the value",
    lookups: 0,
    rejects: [8],
    yaml: workflow(`uses: # v1.2.3\n${VALUE_INDENT}${PIN}`),
  },
  {
    description: "no repo",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: a@${SHA} # v1.2.3`),
  },
  {
    description: "an empty path segment",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: a/b//c@${SHA} # v1.2.3`),
  },
  {
    description: "a trailing slash",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: a/b/@${SHA} # v1.2.3`),
  },
  {
    description: "a character outside the rule's set",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: a~x/b@${SHA} # v1.2.3`),
  },
  {
    description: "a non-ASCII owner",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: é/b@${SHA} # v1.2.3`),
  },
  {
    description: "a non-ASCII repo",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: a/ü@${SHA} # v1.2.3`),
  },
  {
    description: "a fullwidth digit",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: a\uFF11/b@${SHA} # v1.2.3`),
  },
  {
    description: "a .. owner",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: ../b@${SHA} # v1.2.3`),
  },
  {
    description: "a .. repo",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: a/..@${SHA} # v1.2.3`),
  },
  {
    description: "a . path segment",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: a/b/./c@${SHA} # v1.2.3`),
  },
  {
    description: "a .. path segment",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: a/b/../c@${SHA} # v1.2.3`),
  },
  {
    description: "a flow mapping with the tag after it",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`{uses: ${PIN}} # v1.2.3`),
  },
  {
    description: "CRLF line endings with no tag comment",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: ${PIN}`).replaceAll("\n", "\r\n"),
  },
  {
    description: "an empty value",
    lookups: 0,
    rejects: [7],
    yaml: workflow("uses:"),
  },
  {
    description: "an empty value before a blank line",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses:\n\n${KEY_INDENT}name: x`),
  },
  {
    description: "an empty quoted value",
    lookups: 0,
    rejects: [7],
    yaml: workflow('uses: ""'),
  },
  {
    description: "a bare anchor",
    lookups: 0,
    rejects: [7],
    yaml: workflow("uses: &v"),
  },
  {
    description: "a bare tag",
    lookups: 0,
    rejects: [7],
    yaml: workflow("uses: !!str"),
  },
  {
    description: "a null",
    lookups: 0,
    rejects: [7],
    yaml: workflow("uses: ~"),
  },
  {
    description: "a number",
    lookups: 0,
    rejects: [7],
    yaml: workflow("uses: 1"),
  },
  {
    description: "a boolean",
    lookups: 0,
    rejects: [7],
    yaml: workflow("uses: true"),
  },
  {
    description: "a folded block scalar with the tag in its header",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: >- # v1.2.3\n${VALUE_INDENT}${PIN}`),
  },
  {
    description: "a literal block scalar",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: |\n${VALUE_INDENT}${PIN} # v1.2.3`),
  },
  {
    description: "a double-quoted pin ending in an escaped line break",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: "${PIN}\\n" # v1.2.3`),
  },
  {
    description: "a double-quoted pin with an escaped tab",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: "a/b\\t@${SHA}" # v1.2.3`),
  },
  {
    description: "a NUL in a double-quoted value",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: "a\\0x/b@${SHA}" # v1.2.3`),
  },
  {
    description: "a tagged folded block scalar with the tag in its header",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: !!str >- # v1.2.3\n${VALUE_INDENT}${PIN}`),
  },
  {
    description: "an anchored folded block scalar with the tag in its header",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: &v >- # v1.2.3\n${VALUE_INDENT}${PIN}`),
  },
  {
    description: "a plain scalar over two lines",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: a/b@\n${VALUE_INDENT}${SHA} # v1.2.3`),
  },
  {
    description: "a double-quoted scalar over two lines",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: "a/b@\n${VALUE_INDENT}${SHA}" # v1.2.3`),
  },
  {
    description: "a tagged step",
    lookups: 0,
    rejects: [8],
    yaml: workflow(`!x\n${KEY_INDENT}uses: a/b@v1`),
  },
  {
    description: "an input named uses under with:",
    lookups: 1,
    rejects: [9],
    yaml: workflow(
      `uses: ${PIN} # v1.2.3\n${KEY_INDENT}with:\n${VALUE_INDENT}uses: x`
    ),
  },
  {
    description: "a merge key over an unpinned anchor",
    lookups: 0,
    rejects: [2],
    yaml: "base: &b\n  uses: a/b@v1\njob:\n  <<: *b\n",
  },
  {
    description: "a merge key over a flow mapping",
    lookups: 0,
    rejects: [2],
    yaml: "job:\n  <<: {uses: a/b@v1}\n",
  },
  {
    description: "a merge key over a list of anchors",
    lookups: 0,
    rejects: [2],
    yaml: "x: &x\n  uses: a/b@v1\ny: &y\n  z: 1\njob:\n  <<: [*x, *y]\n",
  },
  {
    description: "two documents",
    lookups: 1,
    rejects: [1, 3],
    script: { reason: MANAGER_REASON, rejects: [1] },
    yaml: `uses: a/b@v1\n---\nuses: ${PIN} # v1.2.3\n`,
  },
  {
    description: "tab indentation",
    lookups: 0,
    rejects: "unparsed",
    yaml: "jobs:\n\tuses: a/b@v1\n",
  },
  {
    description: "an alias",
    lookups: 1,
    rejects: [7, 8],
    script: {
      reason:
        "the script checks the anchor's own value, where it's written; " +
        "how it's written is the rule's",
      rejects: [],
    },
    yaml: workflow(`uses: &v ${PIN} # v1.2.3\n      - uses: *v`),
  },
  {
    description: "an alias key, with a SHA that isn't its tag's",
    lookups: 0,
    rejects: [8],
    script: {
      reason:
        "yq reads an alias key by its anchor's name, here u, not by what " +
        "it marks; the rule reports every one whose anchor marks uses, " +
        "whatever its value",
      rejects: [],
    },
    yaml: `a: &u uses\n${workflow(`*u : a/b@${OTHER_SHA} # v1.2.3`)}`,
  },
  {
    description: "an alias key named uses whose anchor marks another key",
    lookups: 0,
    rejects: [],
    script: {
      reason:
        "yq reads an alias key by its anchor's name, so it checks *uses as " +
        "a pin, whatever &uses marks, which fails closed",
      rejects: [8],
    },
    yaml: `a: &uses foo\n${workflow("*uses : a/b@v1")}`,
  },
  {
    description: "an alias key with no anchor before it",
    lookups: 0,
    rejects: [],
    script: {
      reason:
        "yq refuses an alias it can't resolve, which fails the same job; " +
        "the rule's parser reads it, and the rule can't tell it's uses",
      rejects: "unparsed",
    },
    yaml: workflow(`*u : ${PIN} # v1.2.3`),
  },
  {
    description: "a uses inside a mapping key, with a SHA that isn't its tag's",
    lookups: 0,
    rejects: [8],
    script: {
      reason:
        "yq's .. never descends into a key; the rule reports every uses " +
        "inside one, whatever its value",
      rejects: [],
    },
    yaml: workflow(
      `?\n${KEY_INDENT}  uses: a/b@${OTHER_SHA} # v1.2.3\n${KEY_INDENT}: x`
    ),
  },
  {
    description: "a local path that climbs out",
    lookups: 0,
    rejects: [7],
    script: {
      reason: "the script skips local paths, whose form is the rule's",
      rejects: [],
    },
    yaml: workflow("uses: ./../x"),
  },
  {
    description: "a local path with a space",
    lookups: 0,
    rejects: [7],
    script: {
      reason: "the script skips local paths, whose form is the rule's",
      rejects: [],
    },
    yaml: workflow('uses: "./a b"'),
  },
  {
    description: "a . owner",
    lookups: 0,
    rejects: [7],
    script: {
      reason: "the script reads it as a local path, whose form is the rule's",
      rejects: [],
    },
    yaml: workflow(`uses: ./b@${SHA} # v1.2.3`),
  },
  {
    description: "an image pinned by tag",
    lookups: 0,
    rejects: [7],
    script: { reason: IMAGE_REASON, rejects: [] },
    yaml: workflow("uses: docker://alpine:3"),
  },
  ...[
    ["an anchored value", `uses: &v ${IMAGE}`, 7],
    ["a tagged key", `!!str uses: ${IMAGE}`, 7],
    ["a value on the next line", `uses:\n${VALUE_INDENT}${IMAGE}`, 8],
    ["a one-line flow mapping", `{uses: ${IMAGE}}`, 7],
    ["a tab before its comment", `uses: ${IMAGE}\t# alpine`, 7],
  ].map(([name = "", step = "", line = 0]): Fixture => ({
    description: `an image pinned by digest behind ${String(name)}`,
    lookups: 0,
    rejects: [Number(line)],
    script: { reason: IMAGE_REASON, rejects: [] },
    yaml: workflow(String(step)),
  })),
  ...[
    ["with no tag", `docker://alpine@${DIGEST}`],
    ["by `latest`", `docker://alpine:latest@${DIGEST}`],
    ["with a $ variable", `docker://$R/alpine:3@${DIGEST}`],
    ["named jjloneman/jj-kit", `docker://jjloneman/jj-kit:1@${DIGEST}`],
  ].map(([name = "", uses = ""]): Fixture => ({
    description: `an image pinned by digest ${name}`,
    lookups: 0,
    rejects: [7],
    script: { reason: IMAGE_NAME_REASON, rejects: [] },
    yaml: workflow(`uses: ${uses}`),
  })),
  {
    description: "an image pinned by digest, under a lockfile",
    locked: true,
    lookups: 0,
    rejects: [],
    yaml: workflow(`uses: ${IMAGE} # alpine`),
  },
  {
    description: "an image with a tab before its comment, under a lockfile",
    locked: true,
    lookups: 0,
    rejects: [7],
    script: { reason: IMAGE_REASON, rejects: [] },
    yaml: workflow(`uses: ${IMAGE}\t# alpine`),
  },
  {
    description: "an image pinned by digest in an action",
    file: "actions/x/action.yml",
    lookups: 0,
    rejects: [],
    yaml: `runs:\n  using: composite\n  steps:\n    - uses: ${IMAGE}\n`,
  },
  {
    description: "a duplicate key",
    lookups: 1,
    rejects: "unparsed",
    script: {
      reason: "the rule's parser refuses the file, which fails the same job",
      rejects: [],
    },
    yaml: workflow(`uses: a/b@v1\n${KEY_INDENT}uses: ${PIN} # v1.2.3`),
  },
  {
    description: "lone CR line endings",
    lookups: 1,
    rejects: "unparsed",
    script: {
      reason: "the rule's parser refuses the file, which fails the same job",
      rejects: [],
    },
    yaml: workflow(`uses: ${PIN} # v1.2.3`).replaceAll("\n", "\r"),
  },
  {
    description: "a tagged double-quoted pin",
    lookups: 0,
    rejects: [7],
    yaml: workflow(`uses: !!str "${PIN}" # v1.2.3`),
  },
  {
    description: "the tag comment after a bare anchor, above the value",
    lookups: 1,
    rejects: [8],
    script: {
      reason:
        "yq gives the value the comment, and can't tell it from one after " +
        "the value; the rule fails it in the same job",
      rejects: [],
    },
    yaml: workflow(`uses: &v # v1.2.3\n${VALUE_INDENT}${PIN}`),
  },
  {
    description: "the tag comment after a bare tag, above the value",
    lookups: 1,
    rejects: [8],
    script: {
      reason:
        "yq gives the value the comment, and can't tell it from one after " +
        "the value; the rule fails it in the same job",
      rejects: [],
    },
    yaml: workflow(`uses: !!str # v1.2.3\n${VALUE_INDENT}${PIN}`),
  },
  {
    description: "a SHA that isn't its tag's commit",
    lookups: 1,
    rejects: [],
    script: {
      reason: "only the script asks GitHub which commit the tag names",
      rejects: [7],
    },
    yaml: workflow(`uses: a/b@${OTHER_SHA} # v1.2.3`),
  },
];

/** One of the kit preset's custom managers, as the test reads it. */
type PresetManager = {
  /** The tag filter, with the captured name as a Handlebars field. */
  extractVersionTemplate: string;

  /** The files it reads, each written as `/<regex>/`. */
  managerFilePatterns: string[];

  /** The patterns it matches a file's whole text with. */
  matchStrings: string[];
};

/** The kit's Renovate preset, which consumers extend from `main`. */
const PRESET = path.join(import.meta.dirname, "../../../renovate/actions.json");

/**
 * The kit fixtures the rule refuses but a manager still matches, since the
 * preset's managers read a looser form than the rule passes; listed by
 * description, so a new gap fails the test until it's named here.
 *
 * - Each is harmless: the rule still fails the line, whatever Renovate does
 *   to it.
 *
 * - A comment's name can't be compared with the path's in RE2, which has no
 *   backreference, so another name's tag matches in both managers.
 */
const KNOWN_PRESET_GAPS: readonly string[] = [
  "a kit pin form: a name that only starts the same",
  "a kit pin form: a prerelease",
  "a kit pin form: another action's tag",
  "a kit pin form: its action's name in another case",
  "a kit pin form: no space after the #",
  "a kit pin form: text after its tag",
  "a kit pin form: two spaces after the #",
  "a kit reusable workflow's pin form: another workflow's tag",
];

/**
 * A construct RE2, which Renovate compiles `matchStrings` with, rejects, but a
 * JavaScript `RegExp` accepts: a lookaround or a backreference.
 */
const NOT_RE2 = /\(\?<?[!=]|\\k<|\\\d/u;

/**
 * Tells whether a manager reads a file and matches its text, as Renovate does:
 * a file pattern written as `/<regex>/`, then each `matchStrings` entry with
 * the `g` flag alone.
 *
 * @returns whether the manager would update a pin in the file.
 */
function managerMatches({
  file,
  manager,
  yaml,
}: {
  /** The file's path in the repo. */
  file: string;

  /** The custom manager. */
  manager: PresetManager;

  /** The file's text. */
  yaml: string;
}): boolean {
  const isFileRead = manager.managerFilePatterns.some((pattern) =>
    new RegExp(pattern.slice(1, -1), "u").test(file)
  );

  return (
    isFileRead &&
    manager.matchStrings.some((source) => new RegExp(source, "g").test(yaml))
  );
}

/**
 * Reads the preset's custom managers, failing on any shape the test doesn't
 * expect, so a renamed key can't pass by matching nothing.
 *
 * @param text - the preset's JSON.
 * @returns its custom managers.
 */
function readManagers(text: string): PresetManager[] {
  const preset: unknown = JSON.parse(text);

  if (
    typeof preset !== "object" ||
    preset === null ||
    !("customManagers" in preset) ||
    !Array.isArray(preset.customManagers)
  ) {
    throw new Error("The preset has no customManagers list.");
  }

  return preset.customManagers.map((manager: unknown) => {
    if (
      typeof manager !== "object" ||
      manager === null ||
      !("extractVersionTemplate" in manager) ||
      typeof manager.extractVersionTemplate !== "string" ||
      !("managerFilePatterns" in manager) ||
      !Array.isArray(manager.managerFilePatterns) ||
      !("matchStrings" in manager) ||
      !Array.isArray(manager.matchStrings)
    ) {
      throw new Error("A custom manager is missing a key the test reads.");
    }

    return {
      extractVersionTemplate: manager.extractVersionTemplate,
      managerFilePatterns: manager.managerFilePatterns.map(String),
      matchStrings: manager.matchStrings.map(String),
    };
  });
}

/** The scratch folder holding the fake `gh` and each fixture's repo. */
let scratch = "";

/** The environment the script and `git` run in. */
let scriptEnv: NodeJS.ProcessEnv = {};

/**
 * Runs the script over a scratch repo holding a fixture as its one file,
 * beside a tracked lockfile when the fixture is `locked`.
 *
 * @returns what the script says, and the `gh` calls it made.
 */
async function check({
  file,
  locked,
  yaml,
}: {
  /** The fixture's path in the repo. */
  file: string;

  /** Whether the repo tracks `.github/workflows/actions.lock`. */
  locked: boolean;

  /** The fixture's text. */
  yaml: string;
}): Promise<{
  /** Each `gh` call's arguments, in order. */
  calls: string[];

  /** The pins its last line says it looked up. */
  checked: number;

  /** What it prints on stderr, its `::error` lines included. */
  stderr: string;

  /** What it says about the fixture. */
  verdict: Verdict;
}> {
  const repo = await mkdtemp(path.join(scratch, "repo-"));
  const log = path.join(repo, "gh.log");
  const env = { ...scriptEnv, GH_LOG: log };

  const tracked = locked ? [file, LOCKFILE] : [file];

  await mkdir(path.join(repo, ".github/workflows"), { recursive: true });
  await mkdir(path.dirname(path.join(repo, file)), { recursive: true });
  await writeFile(path.join(repo, file), yaml);
  await writeFile(log, "");

  if (locked) {
    await writeFile(path.join(repo, LOCKFILE), "version: 'v0.0.3'\n");
  }

  await EXEC_FILE("git", ["init", "--quiet"], { cwd: repo, env });

  await EXEC_FILE(
    "git",
    ["-c", "core.autocrlf=false", "add", "--force", "--", ...tracked],
    { cwd: repo, env }
  );

  const { code, stderr, stdout } = await EXEC_FILE(SCRIPT, [], {
    cwd: repo,
    env,
  }).then(
    (result) => ({ code: 0, ...result }),
    (error: unknown) => {
      if (
        error instanceof Error &&
        "stdout" in error &&
        "stderr" in error &&
        typeof error.stdout === "string" &&
        typeof error.stderr === "string"
      ) {
        return { code: 1, stderr: error.stderr, stdout: error.stdout };
      }

      throw error;
    }
  );

  const calls = (await readFile(log, "utf8")).split("\n").filter(Boolean);

  // A line that isn't a number, such as one from a row split by a newline in
  // a value, is `NaN`, which no fixture names, so it fails the test.
  const lines = [
    ...stderr.matchAll(/^::error file=[^,]*,line=(?<line>[^:]*)::/gmu),
  ].map(({ groups }) =>
    /^\d+$/u.test(groups?.line ?? "") ? Number(groups?.line) : Number.NaN
  );

  if (code !== 0 && lines.length === 0) {
    // Anything but `yq`'s own parse error, such as a missing tool, is a
    // failure of the test, not a verdict.
    if (!/^Error: bad file '.+': /u.test(stderr)) {
      throw new Error(`check-action-pins.sh failed: ${stderr}`);
    }

    return { calls, checked: 0, stderr, verdict: "unparsed" };
  }

  return {
    calls,
    checked: Number(
      /^Checked (?<count>\d+) pins/mu.exec(stdout)?.groups?.count
    ),
    stderr,
    verdict: [...new Set(lines)].sort((a, b) => a - b),
  };
}

/**
 * Lints a fixture with the rule alone, at its path in the repo.
 *
 * @returns the lines the rule rejects, or `unparsed`.
 */
function lint({
  file,
  locked,
  yaml,
}: {
  /** The fixture's path in the repo. */
  file: string;

  /** Whether the rule runs with `lockfile` on for the workflows. */
  locked: boolean;

  /** The fixture's text. */
  yaml: string;
}): Verdict {
  const messages = LINTER.verify(
    yaml,
    locked ? LOCKED_LINT_CONFIG : LINT_CONFIG,
    file
  );

  if (messages.some((message) => message.fatal === true)) {
    return "unparsed";
  }

  return [...new Set(messages.map((message) => message.line))].sort(
    (a, b) => a - b
  );
}

describe("pinned-uses and check-action-pins.sh", () => {
  beforeAll(async () => {
    scratch = await mkdtemp(path.join(tmpdir(), "jj-kit-pin-agreement-"));

    const bin = path.join(scratch, "bin");

    await mkdir(bin);
    await writeFile(path.join(bin, "gh"), FAKE_GH, { mode: EXECUTABLE_MODE });

    // A hook's `GIT_DIR` or `GIT_INDEX_FILE` would point the scratch repo's
    // `git` at jj-kit's own, so none reaches it.
    scriptEnv = Object.fromEntries(
      Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_"))
    );

    scriptEnv.PATH = `${bin}${path.delimiter}${process.env.PATH ?? ""}`;

    const yq = await EXEC_FILE("yq", ["--version"], { env: scriptEnv }).catch(
      () => ({ stdout: "" })
    );

    const bash = await EXEC_FILE("bash", ["-c", "echo ${BASH_VERSINFO[0]}"], {
      env: scriptEnv,
    }).catch(() => ({ stdout: "0" }));

    if (!/mikefarah\/yq.* v4\./u.test(yq.stdout)) {
      throw new Error(
        "check-action-pins.sh needs mikefarah's yq v4 on PATH, not " +
          `"${yq.stdout.trim()}".`
      );
    }

    if (Number(bash.stdout) < MIN_BASH_MAJOR) {
      throw new Error(
        `check-action-pins.sh needs bash ${MIN_BASH_MAJOR} or later on ` +
          "PATH, such as Homebrew's."
      );
    }
  });

  afterAll(async () => {
    await rm(scratch, { force: true, recursive: true });
  });

  // Each fixture waits on its own processes, so they run side by side; a
  // concurrent test asserts through its own `expect`.
  test.concurrent.for(FIXTURES)(
    "$description",
    async (
      {
        error = "",
        file = WORKFLOW_FILE,
        locked = false,
        lookup = LOOKUP,
        lookups,
        rejects,
        script,
        yaml,
      },
      { expect }
    ) => {
      // Given - a fixture, and what each check should say about it

      // When - each check reads it
      const ruleVerdict = lint({ file, locked, yaml });

      const { calls, checked, stderr, verdict } = await check({
        file,
        locked,
        yaml,
      });

      /*
       * Then - both say what the fixture names, a `script` names a real
       * difference, the script's error names any form the fixture asks for,
       * and it looked up only the fixture's one tag
       */
      expect(ruleVerdict).toStrictEqual(rejects);
      expect(verdict).toStrictEqual(script?.rejects ?? rejects);
      expect(script?.rejects).not.toStrictEqual(rejects);
      expect(stderr).toContain(error);

      expect(calls).toStrictEqual(
        Array.from({ length: lookups }, () => lookup)
      );

      expect(checked).toBe(lookups);
    }
  );
});

describe("the kit's Renovate preset and pinned-uses", () => {
  /** The kit fixtures, the only ones the preset's managers are for. */
  const kitFixtures = FIXTURES.filter(({ yaml }) =>
    /jjloneman\/jj-kit[/@]/iu.test(yaml)
  );

  test("each kit pin the rule passes matches exactly one manager", async () => {
    // Given - the preset's managers and the kit fixtures the rule passes
    const managers = readManagers(await readFile(PRESET, "utf8"));

    const passed = kitFixtures.filter(
      ({ file = WORKFLOW_FILE, locked = false, rejects, yaml }) =>
        Array.isArray(rejects) &&
        rejects.length === 0 &&
        lint({ file, locked, yaml }).length === 0
    );

    // When - each manager reads each fixture
    const counts = passed.map(
      ({ description, file = WORKFLOW_FILE, yaml }) => ({
        description,
        matches: managers.filter((manager) =>
          managerMatches({ file, manager, yaml })
        ).length,
      })
    );

    // Then - one manager updates each, and none is left to the other
    expect(passed.length).toBeGreaterThan(0);

    expect(counts.filter(({ matches }) => matches !== 1)).toStrictEqual([]);
  });

  test("a kit pin the rule refuses matches no manager, but the known gaps", async () => {
    // Given - the preset's managers and the kit fixtures the rule refuses
    const managers = readManagers(await readFile(PRESET, "utf8"));

    const refused = kitFixtures.filter(
      ({ file = WORKFLOW_FILE, locked = false, yaml }) =>
        lint({ file, locked, yaml }) !== "unparsed" &&
        lint({ file, locked, yaml }).length > 0
    );

    // When - each manager reads each fixture
    const matched = refused
      .filter(({ file = WORKFLOW_FILE, yaml }) =>
        managers.some((manager) => managerMatches({ file, manager, yaml }))
      )
      .map(({ description }) => description)
      .sort();

    // Then - only the named gaps match, so a new one fails until it's named
    expect(matched).toStrictEqual([...KNOWN_PRESET_GAPS].sort());
  });

  test("its patterns hold only what RE2 reads as JavaScript does", async () => {
    // Given - the preset's managers
    const managers = readManagers(await readFile(PRESET, "utf8"));

    // When - each pattern is checked for a construct RE2 rejects
    const offending = managers
      .flatMap(({ matchStrings }) => matchStrings)
      .filter((source) => NOT_RE2.test(source));

    // Then - none holds one
    expect(offending).toStrictEqual([]);
  });

  test("a path that only looks like a kit workflow matches no manager", async () => {
    // Given - the preset's managers and a path whose dots are other letters
    const managers = readManagers(await readFile(PRESET, "utf8"));

    const yaml = callerJob(
      `uses: jjloneman/jj-kit/xgithub/workflows/scorecard-yml@${SHA} # scorecard@1.2.3`
    );

    // When - each manager reads it
    const matches = managers.filter((manager) =>
      managerMatches({ file: WORKFLOW_FILE, manager, yaml })
    );

    // Then - none does, since each `.` is escaped
    expect(matches).toStrictEqual([]);
  });

  test("each manager's tag filter keeps its own name's tags alone", async () => {
    // Given - the preset's managers, each filter filled with one name
    const managers = readManagers(await readFile(PRESET, "utf8"));

    const filters = managers.map(
      ({ extractVersionTemplate }) =>
        new RegExp(
          extractVersionTemplate.replace(/\{\{\{\w+\}\}\}/u, "setup"),
          "u"
        )
    );

    // When - each reads its own tag and a longer name's
    const verdicts = filters.map((filter) => [
      filter.exec("setup@1.2.3")?.groups?.version,
      filter.test("setup-x@1.2.3"),
    ]);

    // Then - each takes the version from its own tag alone
    expect(verdicts).toStrictEqual(managers.map(() => ["1.2.3", false]));
  });
});
