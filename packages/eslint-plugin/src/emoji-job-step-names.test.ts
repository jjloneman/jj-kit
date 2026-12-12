import { RuleTester } from "eslint";
import ymlPlugin from "eslint-plugin-yml";
import { describe, test } from "vitest";

import { EMOJI_JOB_STEP_NAMES } from "./emoji-job-step-names.ts";

/*
 * RuleTester calls `describe` and `it` itself, so hand it Vitest's.
 *
 * - The cases parse as YAML through eslint-plugin-yml's language, as a repo's
 *   GitHub YAML does under its flat configs.
 */
RuleTester.describe = describe;
RuleTester.it = test;
RuleTester.itOnly = test.only;

/** Runs the rule's cases, one Vitest test each, as YAML. */
const RULE_TESTER = new RuleTester({
  language: "yml/yaml",
  plugins: { yml: ymlPlugin },
});

/**
 * Builds a composite action whose one step is named `name`.
 *
 * @param name - the step's `name` value, as written.
 * @returns the action's YAML.
 */
function action(name: string): string {
  return [
    "name: x",
    "runs:",
    "  using: composite",
    "  steps:",
    `    - name: ${name}`,
    "      run: echo",
    "",
  ].join("\n");
}

/**
 * Builds a one-job workflow whose job is named `job` and whose one step is
 * named `step`.
 *
 * @returns the workflow's YAML.
 */
function workflow({
  job = "🧪 Tests",
  step = "🧪 Run",
}: {
  /** The job's `name` value, as written. */
  job?: string;

  /** The step's `name` value, as written. */
  step?: string;
}): string {
  return [
    "name: x",
    "on: push",
    "jobs:",
    "  test:",
    `    name: ${job}`,
    "    runs-on: ubuntu-latest",
    "    steps:",
    `      - name: ${step}`,
    "        run: echo",
    "",
  ].join("\n");
}

RULE_TESTER.run("emoji-job-step-names", EMOJI_JOB_STEP_NAMES, {
  invalid: [
    {
      code: workflow({ job: "Tests" }),
      errors: [
        { column: 11, data: { name: "Tests" }, line: 5, messageId: "emoji" },
      ],
      name: "a job's name",
    },
    {
      code: workflow({ step: "Run" }),
      errors: [{ column: 15, line: 8, messageId: "emoji" }],
      name: "a workflow step's name",
    },
    {
      code: action("Run"),
      errors: [{ line: 5, messageId: "emoji" }],
      name: "a composite action step's name",
    },
    {
      code: workflow({ job: "Tests 🧪" }),
      errors: [{ messageId: "emoji" }],
      name: "an emoji at the end, not the start",
    },
    {
      code: action("☁ Upload"),
      errors: [{ messageId: "emoji" }],
      name: "a text-default symbol without U+FE0F",
    },
    {
      code: action("⬆ Upload"),
      errors: [{ messageId: "emoji" }],
      name: "an arrow without U+FE0F",
    },
    {
      code: action("1 Upload"),
      errors: [{ messageId: "emoji" }],
      name: "a bare digit, which Unicode's Emoji property includes",
    },
    {
      code: action('"# Upload"'),
      errors: [{ messageId: "emoji" }],
      name: "a bare number sign",
    },
    {
      code: action("© Upload"),
      errors: [{ messageId: "emoji" }],
      name: "a copyright sign without U+FE0F",
    },
    {
      code: action("🇳 Upload"),
      errors: [{ messageId: "emoji" }],
      name: "a lone regional indicator",
    },
    {
      code: action("'${{ matrix.os }}'"),
      errors: [{ messageId: "emoji" }],
      name: "an expression",
    },
    {
      code: action("123"),
      errors: [{ data: { name: "123" }, messageId: "emoji" }],
      name: "a number",
    },
    {
      code: action("0x1F"),
      errors: [{ data: { name: "0x1F" }, messageId: "emoji" }],
      name: "a hex number, quoted as written",
    },
    {
      code: action(".inf"),
      errors: [{ data: { name: ".inf" }, messageId: "emoji" }],
      name: "an infinite number, quoted as written",
    },
    {
      code: action("true"),
      errors: [{ messageId: "emoji" }],
      name: "a boolean",
    },
    {
      code: action("&n Run"),
      errors: [{ messageId: "emoji" }],
      name: "an anchored name",
    },
    {
      code: action("!!str Run"),
      errors: [{ messageId: "emoji" }],
      name: "a tagged name",
    },
    {
      code: action("*n"),
      errors: [{ messageId: "alias" }],
      name: "an alias, which the rule can't follow",
    },
    {
      code: workflow({ job: "Tests" })
        .replace("on: push", "on: push\nx: &n name")
        .replace("    name:", "    *n :"),
      errors: [{ data: { name: "Tests" }, messageId: "emoji" }],
      name: "a job name behind an alias key",
    },
    {
      code: workflow({ step: "Run" })
        .replace("on: push", "on: push\nx: &n name")
        .replace("- name:", "- *n :"),
      errors: [{ data: { name: "Run" }, messageId: "emoji" }],
      name: "a step name behind an alias key",
    },
    {
      code: action("Run")
        .replace("name: x", "name: x\nx: &n name")
        .replace("- name:", "- *n :"),
      errors: [{ data: { name: "Run" }, messageId: "emoji" }],
      name: "an action step's name behind an alias key",
    },
    {
      code: workflow({ step: "Run" })
        .replace("on: push", "on: push\nx: &s steps")
        .replace("    steps:", "    *s :"),
      errors: [{ data: { name: "Run" }, messageId: "emoji" }],
      name: "a steps key written as an alias",
    },
    {
      code: workflow({ job: "Tests" })
        .replace("on: push", "on: push\nx: &j jobs")
        .replace("jobs:", "*j :"),
      errors: [{ data: { name: "Tests" }, messageId: "emoji" }],
      name: "a jobs key written as an alias",
    },
    {
      code: action("Run")
        .replace("name: x", "name: x\nx: &r runs")
        .replace("runs:", "*r :"),
      errors: [{ data: { name: "Run" }, messageId: "emoji" }],
      name: "a runs key written as an alias",
    },
    {
      code: workflow({ step: "Run" })
        .replace("on: push", "on: push\nx: &s steps")
        .replace("    steps:", "    *s :")
        .replace("- name:", "- &s y: 1\n        name:"),
      errors: [{ data: { name: "Run" }, messageId: "emoji" }],
      name: "an alias key read by the anchor before it, not a later one",
    },
    {
      code: workflow({ job: "Tests" })
        .replace("on: push", "on: push\nx: &t 5")
        .replace("  test:", "  *t :"),
      errors: [{ data: { name: "Tests" }, messageId: "emoji" }],
      name: "a job id written as an alias to a number",
    },
    {
      code: workflow({ job: "Tests" }).replace("  test:", "  5:"),
      errors: [{ data: { name: "Tests" }, messageId: "emoji" }],
      name: "a number as a job id",
    },
    {
      code: workflow({ job: "Tests" })
        .replace("name: x", "x: &n name\n---\nname: x")
        .replace("    name:", "    *n :"),
      errors: [{ data: { name: "Tests" }, messageId: "emoji" }],
      name: "an alias key whose anchor is in an earlier document",
    },
    {
      code: workflow({ job: "Tests" }).replace("    name:", "    &n name:"),
      errors: [{ messageId: "emoji" }],
      name: "a name behind an anchored key",
    },
    {
      code: workflow({ job: "Tests" }).replace("  test:", "  test: &job"),
      errors: [{ messageId: "emoji" }],
      name: "an anchored job",
    },
    {
      code: workflow({ step: "Run" }).replace("- name:", "- &s\n        name:"),
      errors: [{ messageId: "emoji" }],
      name: "an anchored step",
    },
    {
      code: workflow({ step: "Run" }).replace("steps:", "steps: &steps"),
      errors: [{ messageId: "emoji" }],
      name: "an anchored steps list",
    },
    {
      code: workflow({ step: "Run" }).replace("steps:", "!!str steps:"),
      errors: [{ messageId: "emoji" }],
      name: "a tagged steps key",
    },
    {
      code: workflow({ job: "Tests" }).replace("jobs:", "&j jobs:"),
      errors: [{ messageId: "emoji" }],
      name: "an anchored jobs key",
    },
    {
      code: action("Run").replace("runs:", "!!str runs:"),
      errors: [{ messageId: "emoji" }],
      name: "a tagged runs key",
    },
    {
      code: ["jobs:", "  true:", "    name: Build", ""].join("\n"),
      errors: [{ line: 3, messageId: "emoji" }],
      name: "a job whose id YAML reads as a boolean",
    },
    {
      code: ["name: a", "---", workflow({ job: "Tests" })].join("\n"),
      errors: [{ line: 7, messageId: "emoji" }],
      name: "a job in the second of two documents",
    },
  ],
  valid: [
    {
      code: workflow({ job: "Tests" })
        .replace("on: push", "on: push\nx: &n other")
        .replace("    name: Tests", "    *n : &n name"),
      name: "an alias key read by the anchor before it, not its own value's",
    },
    {
      code: workflow({ job: "Tests" })
        .replace("on: push", "on: push\nx: &e")
        .replace("    name:", "    *e :"),
      name: "an alias key whose anchor marks nothing",
    },
    {
      code: workflow({})
        .replace("on: push", "on: push\nx: &n name")
        .replace("    name:", "    *n :"),
      name: "a job name with an emoji behind an alias key",
    },
    {
      code: workflow({ job: "Tests" })
        .replace("on: push", "on: push\nx: &n label")
        .replace("    name:", "    *n :"),
      name: "an alias key whose anchor marks another key",
    },
    {
      code: workflow({ job: "Tests" })
        .replace("on: push", "on: push\nx: &m { a: 1 }")
        .replace("    name:", "    *m :"),
      name: "an alias key whose anchor marks a mapping",
    },
    { code: workflow({}), name: "a named job and step, each with an emoji" },
    { code: action("☁️ Upload"), name: "a text-default symbol with U+FE0F" },
    { code: action("⬆️ Upload"), name: "an arrow with U+FE0F" },
    { code: action("1️⃣ First"), name: "a keycap" },
    { code: action("🇳🇱 Dutch"), name: "a flag" },
    { code: action("👩‍💻 Code"), name: "a ZWJ sequence" },
    { code: action("🏳️‍🌈 Pride"), name: "a ZWJ sequence with U+FE0F" },
    { code: action("👍🏽 Approve"), name: "a skin-tone modifier" },
    { code: action("✅ Pass"), name: "an emoji-default symbol without U+FE0F" },
    { code: action("🧹Lint"), name: "no space after the emoji" },
    { code: action("'🧪 Run'"), name: "a quoted name" },
    { code: action(""), name: "an empty name, which is no name" },
    { code: action("~"), name: "a null name" },
    { code: action('""'), name: "a quoted empty name" },
    { code: action("' '"), name: "a blank name" },
    {
      code: ["jobs:", "  - name: Listed", ""].join("\n"),
      name: "a jobs list rather than a mapping",
    },
    { code: action("null"), name: "a null name spelled out" },
    { code: action("!!str"), name: "a tag that marks nothing" },
    { code: action("{ a: 1 }"), name: "a name that's a mapping" },
    {
      code: workflow({}).replace("- name: 🧪 Run", "- uses: a/b"),
      name: "an unnamed step",
    },
    {
      code: workflow({}).replace("run: echo", "with:\n          name: upload"),
      name: "an action input named name",
    },
    {
      code: [
        "jobs:",
        "  a:",
        "    environment:",
        "      name: prod",
        "    strategy:",
        "      matrix:",
        "        include:",
        "          - name: linux",
        "    services:",
        "      db:",
        "        name: postgres",
        "",
      ].join("\n"),
      name: "names under environment, a matrix and a service",
    },
    {
      code: ["jobs:", "  name:", "    runs-on: x", ""].join("\n"),
      name: "a job whose id is name",
    },
    {
      code: ["name: CI", "on: push", "jobs: {}", ""].join("\n"),
      name: "a workflow's own name",
    },
    {
      code: [
        "name: Bug",
        "description: x",
        "body:",
        "  - type: input",
        "    attributes:",
        "      label: x",
        "    id: x",
        "",
      ].join("\n"),
      name: "an issue form's own name",
    },
    {
      code: ["a:", "  jobs:", "    b:", "      name: Nested", ""].join("\n"),
      name: "a jobs key that isn't at the top level",
    },
    {
      code: ["a:", "  runs:", "    steps:", "      - name: Nested", ""].join(
        "\n"
      ),
      name: "a runs key that isn't at the top level",
    },
    {
      code: ["steps:", "  - name: Top", ""].join("\n"),
      name: "a top-level steps list",
    },
    {
      code: ["- jobs:", "    a:", "      name: Listed", ""].join("\n"),
      name: "a jobs key inside a root list",
    },
    {
      code: ["jobs:", "  a:", "    steps:", "      - - name: Nested", ""].join(
        "\n"
      ),
      name: "a list inside a steps list",
    },
    {
      code: ["jobs:", "  a:", "    other:", "      - name: x", ""].join("\n"),
      name: "a list under a key other than steps",
    },
    {
      code: ["? [a]", ": b", "name: x", ""].join("\n"),
      name: "a pair whose key isn't a scalar",
    },
    { code: "? \n: a\n", name: "a pair with an empty key" },
    { code: "!!str : a\n", name: "a tag that marks no key" },
    {
      code: [
        "jobs:",
        "  a:",
        "    steps:",
        "      b:",
        "        name: x",
        "",
      ].join("\n"),
      name: "a steps mapping rather than a list",
    },
  ],
});
