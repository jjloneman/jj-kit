import { Linter, RuleTester } from "eslint";
import ymlPlugin from "eslint-plugin-yml";
import { describe, expect, test } from "vitest";

import { PINNED_USES } from "./pinned-uses.ts";

/*
 * RuleTester calls `describe` and `it` itself, so hand it Vitest's.
 *
 * - The cases parse as YAML through eslint-plugin-yml's language, as a repo's
 *   GitHub YAML does under its flat configs.
 */
RuleTester.describe = describe;
RuleTester.it = test;
RuleTester.itOnly = test.only;

/** A 40-character commit SHA, fabricated. */
const SHA = "0123456789abcdef0123456789abcdef01234567";

/** The folder that holds jj-kit's own actions, as a consumer names them. */
const KIT = "jjloneman/jj-kit/actions";

/** The folder that holds jj-kit's own reusable workflows. */
const KIT_WORKFLOWS = "jjloneman/jj-kit/.github/workflows";

/** A fabricated 64-digit `sha256` digest. */
const DIGEST = `sha256:${SHA}${SHA.slice(0, 24)}`;

/** An image pinned by tag and a fabricated digest. */
const IMAGE = `docker://alpine:3.20@${DIGEST}`;

/** Runs the rule's cases, one Vitest test each, as YAML. */
const RULE_TESTER = new RuleTester({
  language: "yml/yaml",
  plugins: { yml: ymlPlugin },
});

/**
 * Builds a one-job workflow whose one step is `step`.
 *
 * @param step - the step's text after `- `, such as `uses: a/b@v1`.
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

RULE_TESTER.run("pinned-uses", PINNED_USES, {
  invalid: [
    {
      code: workflow("uses: a/b@v1.2.3"),
      errors: [{ data: { uses: "a/b@v1.2.3" }, line: 7, messageId: "sha" }],
      name: "a tag",
    },
    {
      code: workflow("uses: a/b@v1.2.3"),
      errors: [{ messageId: "sha" }],
      name: "an exact tag with the lockfile option off",
      options: [{ lockfile: false }],
    },
    ...[
      ["a major tag", "a/b@v1"],
      ["a minor tag", "a/b@v1.2"],
      ["a branch", "a/b@main"],
      ["a tag without its v", "a/b@1.2.3"],
      ["a prerelease tag", "a/b@v1.2.3-rc.1"],
      ["a tag behind two prefixes", "a/b@x/y/v1.2.3"],
      ["a tag behind a .. prefix", "a/b@../v1.2.3"],
      ["a tag with a .. path segment", "a/../b@v1.2.3"],
      ["a reusable workflow's tag", "a/b/.github/workflows/c.yml@v1.2.3"],
      ["a short SHA", "a/b@0123456"],
    ].map(([name = "", uses = ""]) => ({
      code: workflow(`uses: ${uses}`),
      errors: [{ data: { uses }, line: 7, messageId: "locked" }],
      name: `${name} under a lockfile`,
      options: [{ lockfile: true }],
    })),
    {
      code: workflow(`uses: a/b@${SHA}`),
      errors: [{ messageId: "tag" }],
      name: "a full SHA with no tag under a lockfile",
      options: [{ lockfile: true }],
    },
    ...[
      ["a bare $/", "$/"],
      ["a $/ path that climbs out", "$/../x"],
      ["a $/ path through a . segment", "$/a/./b"],
      ["a $/ path with a space", '"$/a b"'],
      ["a $/ path with a ref", "$/a@v1.2.3"],
      ["a $ path with no slash", "$actions/setup"],
    ].map(([name = "", uses = ""]) => ({
      code: workflow(`uses: ${uses}`),
      errors: [{ messageId: "sha" }],
      name,
    })),
    {
      code: workflow("uses:"),
      errors: [{ column: 9, line: 7, messageId: "empty" }],
      name: "an empty uses",
    },
    {
      code: workflow("uses: !!str"),
      errors: [{ messageId: "empty" }],
      name: "a tag that marks nothing",
    },
    {
      code: workflow("uses: &co"),
      errors: [{ messageId: "empty" }],
      name: "an anchor that marks nothing",
    },
    {
      code: workflow(`uses: ../b@${SHA} # v1.2.3`),
      errors: [{ messageId: "sha" }],
      name: "a .. owner",
    },
    {
      code: workflow(`uses: a/.@${SHA} # v1.2.3`),
      errors: [{ messageId: "sha" }],
      name: "a . repo",
    },
    {
      code: workflow(`uses: a/b/../c@${SHA} # v1.2.3`),
      errors: [{ messageId: "sha" }],
      name: "a .. path segment",
    },
    {
      code: workflow("uses: a/b@0123456"),
      errors: [{ messageId: "sha" }],
      name: "a short SHA",
    },
    {
      code: workflow("uses: ./../x"),
      errors: [{ messageId: "sha" }],
      name: "a local path that climbs out",
    },
    {
      code: workflow("uses: ./a/../b"),
      errors: [{ messageId: "sha" }],
      name: "a local path that climbs out partway",
    },
    {
      code: workflow("uses: ./a/./b"),
      errors: [{ messageId: "sha" }],
      name: "a local path with a dot segment",
    },
    {
      code: workflow("uses: &co a/b@v1.2.3"),
      errors: [{ messageId: "sha" }],
      name: "an anchored tag",
    },
    {
      code: workflow("uses: !!str a/b@v1.2.3"),
      errors: [{ messageId: "sha" }],
      name: "a tagged tag pin",
    },
    {
      code: workflow("&k uses: a/b@v1.2.3"),
      errors: [{ messageId: "sha" }],
      name: "a tag pin behind an anchored key",
    },
    {
      code: workflow("!!str uses: a/b@v1.2.3"),
      errors: [{ messageId: "sha" }],
      name: "a tag pin behind a tagged key",
    },
    {
      code: workflow(`uses: &co a/b@${SHA}`),
      errors: [{ messageId: "manager" }],
      name: "an anchored SHA with no comment",
    },
    {
      code: [
        `pin: &co a/b@${SHA} # v1.2.3`,
        "steps:",
        "  - uses: *co",
        "",
      ].join("\n"),
      errors: [{ line: 3, messageId: "alias" }],
      name: "an alias, which the rule can't follow",
    },
    ...[
      ["an unpinned value", "*u : a/b@v1"],
      ["a SHA pin", `*u : a/b@${SHA} # v1.2.3`],
      ["a kit pin", `*u : ${KIT}/setup@${SHA} # setup@1.2.3`],
      ["a local path", "*u : ./x"],
      ["an empty value", "*u :"],
      ["a flow mapping", "{ *u : a/b@v1 }"],
      ["an explicit key", "? *u\n        : a/b@v1"],
    ].map(([name = "", step = ""]) => ({
      code: `a: &u uses\n${workflow(step)}`,
      errors: [{ line: 8, messageId: "aliasKey" }],
      name: `an alias key with ${name}`,
    })),
    ...[
      ["a tag", "!!str &u uses"],
      ["a double-quoted value", '&u "uses"'],
      ["a single-quoted value", "&u 'uses'"],
      ["a redefinition", "&u name\nb: &u uses"],
    ].map(([name = "", anchored = ""]) => ({
      code: `a: ${anchored}\n${workflow("*u : a/b@v1")}`,
      errors: [{ messageId: "aliasKey" }],
      name: `an alias key to an anchor with ${name}`,
    })),
    {
      code: `a: &u |-\n  uses\n${workflow("*u : a/b@v1")}`,
      errors: [{ line: 9, messageId: "aliasKey" }],
      name: "an alias key to a block scalar",
    },
    {
      code: `a: &u uses\nb: &v a/b@v1\n${workflow("*u : *v")}`,
      errors: [{ line: 9, messageId: "aliasKey" }],
      name: "an alias key with an alias value, reported once",
    },
    {
      code: `a: &u uses\n${workflow("*u : a/b@v1.2.3")}`,
      errors: [{ line: 8, messageId: "aliasKey" }],
      name: "an alias key to an exact tag under lockfile",
      options: [{ lockfile: true }],
    },
    {
      code: `a: &u uses\n---\n${workflow("*u : a/b@v1")}`,
      errors: [{ line: 9, messageId: "aliasKey" }],
      name: "an alias key to an anchor in an earlier document, as yq reads it",
    },
    {
      code: [
        "a: &u uses",
        workflow("*u : a/b@v1").trimEnd(),
        "      - b: &u name",
        "      - *u : a/b@v1",
        "",
      ].join("\n"),
      errors: [{ line: 8, messageId: "aliasKey" }],
      name: "an anchor redefined between two alias keys",
    },
    {
      code: workflow("&u uses: ./x\n        with:\n          *u : x"),
      errors: [{ line: 9, messageId: "aliasKey" }],
      name: "an alias of an anchored uses key, under with",
    },
    ...[
      ["on the ? line", "? uses: a/b@v1\n        : x", 7],
      ["a local path", "? uses: ./x\n        : x", 7],
      [
        "a kit pin",
        `? uses: ${KIT}/setup@${SHA} # setup@1.2.3\n        : x`,
        7,
      ],
      [
        "a SHA pin on its own line",
        `?\n          uses: a/b@${SHA} # v1.2.3\n        : x`,
        8,
      ],
      [
        "a kit pin on its own line",
        `?\n          uses: ${KIT}/setup@${SHA} # setup@1.2.3\n        : x`,
        8,
      ],
      ["a flow key", "{ {uses: a/b@v1}: x }", 7],
      [
        "a sequence key",
        `?\n          - uses: a/b@${SHA} # v1.2.3\n        : x`,
        8,
      ],
    ].map(([name = "", step = "", line = 0]) => ({
      code: workflow(String(step)),
      errors: [{ line: Number(line), messageId: "inKey" }],
      name: `a uses inside a mapping key, ${String(name)}`,
    })),
    {
      code: workflow("?\n          uses: a/b@v1.2.3\n        : x"),
      errors: [{ line: 8, messageId: "inKey" }],
      name: "a uses inside a mapping key, an exact tag under lockfile",
      options: [{ lockfile: true }],
    },
    ...[
      ["a tagged key", `!!str uses: a/b@${SHA}`],
      ["an anchored key", `&k uses: a/b@${SHA}`],
      ["a quoted key", `"uses": a/b@${SHA}`],
      ["a single-quoted key", `'uses': a/b@${SHA}`],
      ["an explicit key", `? uses\n        : a/b@${SHA}`],
      ["a tagged value", `uses: !!str a/b@${SHA}`],
      ["an anchored value", `uses: &v a/b@${SHA}`],
      ["a value on the next line", `uses:\n          a/b@${SHA}`],
      ["an anchor alone on the key's line", `uses: &v\n          a/b@${SHA}`],
      ["an escaped @", `uses: "a/b\\x40${SHA}"`],
      ["an escaped line break", `uses: "a/b@\\\n          ${SHA}"`],
      ["a flow mapping", `{uses: a/b@${SHA} # v1.2.3\n        }`],
    ].map(([name = "", step = ""]) => ({
      code: workflow(step.includes(" # ") ? step : `${step} # v1.2.3`),
      errors: [{ messageId: "manager" }],
      name: `a SHA pin behind ${name}, which the manager skips`,
    })),
    {
      code: `uses: a/b@${SHA} # v1.2.3\n`,
      errors: [{ data: { uses: `a/b@${SHA}` }, line: 1, messageId: "manager" }],
      name: "a SHA pin under an unindented key, which the manager skips",
    },
    {
      code: `- uses: a/b@${SHA} # v1.2.3\n`,
      errors: [{ messageId: "manager" }],
      name: "a SHA pin in a list at the line's start, which the manager skips",
    },
    ...[
      ["a tab", "\t# v1.2.3"],
      ["a space then a tab", " \t# v1.2.3"],
    ].map(([name = "", comment = ""]) => ({
      code: workflow(`uses: a/b@${SHA}${comment}`),
      errors: [{ messageId: "tag" }],
      name: `a SHA pin with ${name} before its tag's #`,
    })),
    ...[
      ["a tagged value", "uses: !!str a/b@v1.2.3"],
      ["an anchored value", "uses: &v a/b@v1.2.3"],
      ["a quoted key", `"uses": a/b@v1.2.3`],
      ["a value on the next line", "uses:\n          a/b@v1.2.3"],
      ["an escaped @", `uses: "a/b\\x40v1.2.3"`],
      ["a one-line flow mapping", "{uses: a/b@v1.2.3}"],
      ["a flow mapping's brace after it", "{\n          uses: a/b@v1.2.3 }"],
      [
        "a flow mapping's comma after it",
        "{\n          uses: a/b@v1.2.3,\n        }",
      ],
      ["a tab before its comment", "uses: a/b@v1.2.3\t# note"],
      ["a space then a tab before its comment", "uses: a/b@v1.2.3 \t# note"],
      ["a quoted tag, a tab before its comment", `uses: "a/b@v1.2.3"\t# note`],
    ].map(([name = "", step = ""]) => ({
      code: workflow(step),
      errors: [{ data: { uses: "a/b@v1.2.3" }, messageId: "managerLocked" }],
      name: `an exact tag behind ${name} under a lockfile`,
      options: [{ lockfile: true }],
    })),
    ...[
      ["a tagged key", `!!str uses: ${IMAGE}`],
      ["an anchored key", `&k uses: ${IMAGE}`],
      ["a quoted key", `"uses": ${IMAGE}`],
      ["an explicit key", `? uses\n        : ${IMAGE}`],
      ["a tagged value", `uses: !!str ${IMAGE}`],
      ["an anchored value", `uses: &v ${IMAGE}`],
      ["a value on the next line", `uses:\n          ${IMAGE}`],
      ["a block scalar", `uses: >-\n          ${IMAGE}`],
      ["an escaped @", `uses: "${IMAGE.replace("@", "\\x40")}"`],
      ["a one-line flow mapping", `{uses: ${IMAGE}}`],
      ["a tab before its comment", `uses: ${IMAGE}\t# alpine`],
      ["a space then a tab before its comment", `uses: ${IMAGE} \t# alpine`],
    ].flatMap(([name = "", step = ""]) =>
      [false, true].map((isLocked) => ({
        code: workflow(step),
        errors: [{ data: { uses: IMAGE }, messageId: "managerImage" }],
        name: `an image behind ${name}${isLocked ? " under a lockfile" : ""}`,
        options: [{ lockfile: isLocked }],
      }))
    ),
    ...[
      ["imageTag", "with no tag", `docker://alpine@${DIGEST}`],
      ["imageTag", "with an empty tag", `docker://alpine:@${DIGEST}`],
      ["imageTag", "by `latest`", `docker://alpine:latest@${DIGEST}`],
      [
        "imageTag",
        "by a port, with no tag",
        `docker://localhost:5000/a@${DIGEST}`,
      ],
      ["imageVariable", "with a $ registry", `docker://$R/alpine:3@${DIGEST}`],
      ["imageVariable", "with a $ tag", `docker://alpine:$T@${DIGEST}`],
      [
        "imageVariable",
        "with an expression",
        `docker://\${{vars.R}}/a:1@${DIGEST}`,
      ],
      [
        "imageKit",
        "named jjloneman/jj-kit",
        `docker://jjloneman/jj-kit:1@${DIGEST}`,
      ],
      [
        "imageKit",
        "under jjloneman/jj-kit",
        `docker://jjloneman/jj-kit/a:1@${DIGEST}`,
      ],
      [
        "imageKit",
        "named in another case",
        `docker://JJLoneman/JJ-Kit:1@${DIGEST}`,
      ],
      [
        "imageKit",
        "named jjloneman/jj-kit, by `latest`",
        `docker://jjloneman/jj-kit:latest@${DIGEST}`,
      ],
      [
        "imageVariable",
        "with a $ name, by `latest`",
        `docker://$R/a:latest@${DIGEST}`,
      ],
    ].flatMap(([messageId = "", name = "", uses = ""]) =>
      [false, true].map((isLocked) => ({
        code: workflow(`uses: ${uses} # x`),
        errors: [{ data: { uses }, messageId }],
        name: `an image ${name}${isLocked ? " under a lockfile" : ""}`,
        options: [{ lockfile: isLocked }],
      }))
    ),
    {
      code: workflow(`uses: docker://:3@${DIGEST}`),
      errors: [{ messageId: "sha" }],
      name: "an image with an empty name",
    },
    {
      code: `uses: ${IMAGE}\n`,
      errors: [{ line: 1, messageId: "managerImage" }],
      name: "an image under an unindented key, which the manager skips",
    },
    {
      code: `steps:\n  - - uses: ${IMAGE}\n`,
      errors: [{ messageId: "managerImage" }],
      name: "an image in a nested list, which the manager skips",
    },
    ...[
      ["sha", false],
      ["locked", true],
    ].map(([messageId = "", lockfile = false]) => ({
      code: workflow(`uses: ${IMAGE.replace("docker", "Docker")}`),
      errors: [{ messageId: String(messageId) }],
      name: `an image with a capitalized prefix, as ${String(messageId)}`,
      options: [{ lockfile: Boolean(lockfile) }],
    })),
    {
      code: workflow("uses: docker://alpine:3"),
      errors: [{ messageId: "sha" }],
      name: "an image by tag",
    },
    ...[
      ["an image by tag", "docker://alpine:3"],
      ["a $/ path that climbs out", "$/../x"],
      ["a ./ path that climbs out", "./../x"],
    ].map(([name = "", uses = ""]) => ({
      code: workflow(`uses: ${uses}`),
      errors: [{ messageId: "sha" }],
      name: `${name} under a lockfile`,
      options: [{ lockfile: true }],
    })),
    {
      code: workflow(`uses: a/b@${SHA}`),
      errors: [{ messageId: "tag" }],
      name: "a full SHA with no comment",
    },
    {
      code: workflow(`uses: a/b@${SHA} # 1.2.3`),
      errors: [{ messageId: "tag" }],
      name: "a full SHA with a tag missing its v",
    },
    {
      code: workflow(`uses: a/b@${SHA} # v1`),
      errors: [{ messageId: "tag" }],
      name: "a full SHA with a short tag",
    },
    {
      code: workflow(`uses: a/b@${SHA} # v1.2.3 and more`),
      errors: [{ messageId: "tag" }],
      name: "a full SHA with text after its tag",
    },
    {
      code: workflow(`uses: a/b@${SHA}\n        # v1.2.3`),
      errors: [{ messageId: "tag" }],
      name: "a full SHA whose tag is on the next line",
    },
    {
      code: workflow("uses: 12"),
      errors: [{ data: { uses: "12" }, messageId: "sha" }],
      name: "a number",
    },
    {
      code: workflow("uses: true"),
      errors: [{ data: { uses: "true" }, messageId: "sha" }],
      name: "a boolean",
    },
    {
      code: workflow(`uses: "a/b@v1.2.3"`),
      errors: [{ column: 15, line: 7, messageId: "sha" }],
      name: "a quoted tag, reported at its opening quote",
    },
    {
      code: workflow(`uses: ${KIT}/setup@${SHA}`),
      errors: [
        { data: { uses: `${KIT}/setup@${SHA}` }, line: 7, messageId: "kit" },
      ],
      name: "a kit action's full SHA with no comment",
    },
    ...[
      ["another action's tag", "# pack-release@1.2.3"],
      ["a tag for a name that only starts the same", "# set@1.2.3"],
      ["a tag for a longer name", "# setup-x@1.2.3"],
      ["a short version", "# setup@1"],
      ["a version with a v", "# setup@v1.2.3"],
      ["a prerelease", "# setup@1.2.3-rc.1"],
      ["text after the tag", "# setup@1.2.3 and more"],
      ["no space after the #", "#setup@1.2.3"],
      ["two spaces after the #", "#  setup@1.2.3"],
      ["a branch", "# main"],
    ].map(([name = "", comment = ""]) => ({
      code: workflow(`uses: ${KIT}/setup@${SHA} ${comment}`),
      errors: [{ messageId: "kit" }],
      name: `a kit action's full SHA with ${name}`,
    })),
    {
      code: workflow(`uses: ${KIT}/setup@${SHA}\n        # setup@1.2.3`),
      errors: [{ messageId: "kit" }],
      name: "a kit action's full SHA whose tag is on the next line",
    },
    ...[
      ["a branch", `${KIT}/setup@main`],
      ["its own tag as the ref", `${KIT}/setup@setup@1.2.3`],
      ["a short SHA", `${KIT}/setup@0123456`],
    ].map(([name = "", uses = ""]) => ({
      code: workflow(`uses: ${uses}`),
      errors: [{ messageId: "kit" }],
      name: `a kit action by ${name}, under a lockfile too`,
      options: [{ lockfile: true }],
    })),
    {
      code: workflow(`uses: a/b@${SHA} # b@1.2.3`),
      errors: [{ messageId: "tag" }],
      name: "another repo's full SHA with a <name>@<x.y.z> tag",
    },
    ...[
      ["in another case", `${KIT.toUpperCase()}/setup@${SHA} # setup@1.2.3`],
      ["in another case with a vX.Y.Z tag", `JJLONEMAN/JJ-KIT@${SHA} # v1.2.3`],
      ["nested under an action", `${KIT}/setup/x@${SHA} # x@1.2.3`],
      [
        "with its action's name in another case",
        `${KIT}/Setup@${SHA} # Setup@1.2.3`,
      ],
      ["at the repo's root", `jjloneman/jj-kit@${SHA} # v1.2.3`],
      [
        "to a reusable workflow",
        `jjloneman/jj-kit/.github/workflows/x.yml@${SHA} # v1.2.3`,
      ],
    ].map(([name = "", uses = ""]) => ({
      code: workflow(`uses: ${uses}`),
      errors: [{ messageId: "kit" }],
      name: `a kit path ${name}`,
    })),
    {
      code: workflow(`uses: ${KIT}/setup@${SHA} # v1.2.3`),
      errors: [{ messageId: "kit" }],
      name: "a kit action's full SHA with a vX.Y.Z tag",
    },
    ...[
      ["another workflow's tag", `scorecard.yml@${SHA} # setup@1.2.3`],
      ["a vX.Y.Z tag", `scorecard.yml@${SHA} # v1.2.3`],
      ["no comment", `scorecard.yml@${SHA}`],
      ["a .yaml file", `scorecard.yaml@${SHA} # scorecard@1.2.3`],
      ["a nested path", `x/scorecard.yml@${SHA} # scorecard@1.2.3`],
      ["its name in another case", `Scorecard.yml@${SHA} # Scorecard@1.2.3`],
      ["a . in its name", `a.b.yml@${SHA} # a.b@1.2.3`],
    ].map(([name = "", uses = ""]) => ({
      code: workflow(`uses: ${KIT_WORKFLOWS}/${uses}`),
      errors: [{ messageId: "kit" }],
      name: `a kit reusable workflow with ${name}`,
    })),
    {
      code: workflow(`uses: ${KIT_WORKFLOWS}/scorecard.yml@v1.2.3`),
      errors: [{ messageId: "kit" }],
      name: "a kit reusable workflow's exact tag under a lockfile",
      options: [{ lockfile: true }],
    },
    {
      code: workflow(`uses: ${KIT}/setup@v1.2.3`),
      errors: [{ data: { uses: `${KIT}/setup@v1.2.3` }, messageId: "kit" }],
      name: "a kit action's exact tag under a lockfile",
      options: [{ lockfile: true }],
    },
    ...[
      ["a quoted key", `"uses": ${KIT}/setup@${SHA}`],
      ["a single-quoted key", `'uses': ${KIT}/setup@${SHA}`],
      ["an explicit key", `? uses\n        : ${KIT}/setup@${SHA}`],
      ["a tagged value", `uses: !!str ${KIT}/setup@${SHA}`],
      ["an anchored value", `uses: &v ${KIT}/setup@${SHA}`],
      ["a value on the next line", `uses:\n          ${KIT}/setup@${SHA}`],
      ["a folded value", `uses: >-\n          ${KIT}/setup@${SHA}`],
      ["an escaped @", `uses: "${KIT}/setup\\x40${SHA}"`],
      ["an escaped line break", `uses: "${KIT}/setup@\\\n          ${SHA}"`],
    ].map(([name = "", step = ""]) => ({
      code: workflow(`${step} # setup@1.2.3`),
      errors: [{ messageId: "kit" }],
      name: `a kit pin behind ${name}`,
    })),
  ],
  valid: [
    {
      code: `a: &u name\n${workflow("uses: ./x\n        *u : build")}`,
      name: "an alias key to another name",
    },
    {
      code: `a: &m { k: v }\n${workflow("uses: ./x\n        *m : y")}`,
      name: "an alias key to a mapping",
    },
    {
      code: workflow("*u : a/b@v1"),
      name: "an alias key with no anchor, which yq fails as unparsed",
    },
    {
      code: `${workflow("*u : a/b@v1")}x: &u uses\n`,
      name: "an alias key before its anchor, which yq fails as unparsed",
    },
    {
      code: workflow("? [uses]\n        : a/b@v1"),
      name: "a sequence key holding uses, which isn't a uses key",
    },
    {
      code: workflow("uses: ./x\n        ?\n        : y"),
      name: "an empty explicit key",
    },
    {
      code: workflow(`uses: a/b@${SHA} # v1.2.3`),
      name: "a full SHA with its tag",
    },
    {
      code: workflow(`uses: a/b@${SHA} # v1.2.3\r\n`),
      name: "a full SHA with its tag before a CRLF line ending",
    },
    {
      code: `x:\n  uses: a/b@${SHA} # v1.2.3`,
      name: "a full SHA with its tag at the end of the file",
    },
    ...[
      ["two spaces before its #", `uses: a/b@${SHA}  # v1.2.3`],
      ["a tab then a space before its #", `uses: a/b@${SHA}\t # v1.2.3`],
      ["a tab after the key", `uses:\ta/b@${SHA} # v1.2.3`],
      ["a space before the colon", `uses : a/b@${SHA} # v1.2.3`],
      ["a single-quoted value", `uses: 'a/b@${SHA}' # v1.2.3`],
      ["a double-quoted value", `uses: "a/b@${SHA}" # v1.2.3`],
      [
        "a flow mapping that starts it on its own line",
        `{\n          uses: a/b@${SHA} # v1.2.3\n        }`,
      ],
      [
        "a key after the step's first",
        `name: x\n        uses: a/b@${SHA} # v1.2.3`,
      ],
    ].map(([name = "", step = ""]) => ({
      code: workflow(step),
      name: `a SHA pin with ${name}, which the manager reads`,
    })),
    {
      code: `title: "a\u2028b"\n${workflow(`uses: a/b@${SHA} # v1.2.3`)}`,
      name: "a SHA pin after a U+2028 in an earlier line",
    },
    ...[
      ["a comment", "uses: a/b@v1.2.3 # note"],
      ["a tab then a space before its comment", "uses: a/b@v1.2.3\t # note"],
      ["spaces after it", "uses: a/b@v1.2.3  "],
      ["a CRLF ending", "uses: 'a/b@v1.2.3'\r\n"],
    ].map(([name = "", step = ""]) => ({
      code: workflow(step),
      name: `an exact tag with ${name} under a lockfile`,
      options: [{ lockfile: true }],
    })),
    {
      code: workflow(`uses: a/b/pack@${SHA} # v1.2.3`),
      name: "a sub-action's full SHA with its tag",
    },
    {
      code: workflow(`uses: ${KIT}/setup@${SHA} # setup@1.2.3`),
      name: "a kit action's full SHA with its own tag",
    },
    {
      code: workflow(`uses: ${KIT}/pack-release@${SHA} # pack-release@0.10.2`),
      name: "a hyphenated kit action's full SHA with its own tag",
    },
    {
      code: workflow(`uses: "${KIT}/setup@${SHA}"\t# setup@1.2.3\r\n`),
      name: "a quoted kit pin, a tab before its tag and a CRLF ending",
    },
    {
      code: workflow(`uses: ${KIT}/setup@${SHA} # setup@1.2.3`),
      name: "a kit action's full SHA with its own tag under a lockfile",
      options: [{ lockfile: true }],
    },
    {
      code: workflow(
        `uses: ${KIT_WORKFLOWS}/scorecard.yml@${SHA} # scorecard@1.2.3`
      ),
      name: "a kit reusable workflow's full SHA with its own tag",
    },
    {
      code: workflow(`uses: ${KIT_WORKFLOWS}/run-x.yml@${SHA} # run-x@0.1.0`),
      name: "a hyphenated kit reusable workflow's SHA under a lockfile",
      options: [{ lockfile: true }],
    },
    ...[
      ["a single-quoted value", `uses: '${KIT}/setup@${SHA}'`],
      ["a tagged key", `!!str uses: ${KIT}/setup@${SHA}`],
      ["an anchored key", `&k uses: ${KIT}/setup@${SHA}`],
      ["a key with a tag and an anchor", `&k !!str uses: ${KIT}/setup@${SHA}`],
      ["a tab after the key", `uses:\t${KIT}/setup@${SHA}`],
    ].map(([name = "", step = ""]) => ({
      code: workflow(`${step} # setup@1.2.3`),
      name: `a kit pin with ${name}, which the preset reads`,
    })),
    {
      code: workflow(`{uses: ${KIT}/setup@${SHA} # setup@1.2.3\n        }`),
      name: "a kit pin in a flow mapping",
    },
    {
      code: `base: &b\n  uses: ${KIT}/setup@${SHA} # setup@1.2.3\njob:\n  <<: *b\n`,
      name: "a merge key over a plain kit pin",
    },
    {
      code: workflow(`uses: jjloneman/jj-kit-other/a@${SHA} # v1.2.3`),
      name: "another repo whose name starts with the kit's",
    },
    { code: workflow("uses: ./actions/setup"), name: "a local path" },
    {
      code: workflow("uses: $/actions/setup"),
      name: "a path from the running commit",
    },
    {
      code: workflow('uses: "$/actions/setup"'),
      name: "a quoted path from the running commit",
    },
    {
      code: workflow("uses: ./.github/workflows/ci.yml"),
      name: "a local reusable workflow under .github",
    },
    {
      code: workflow("uses: a/b@v1.2.3"),
      name: "an exact tag under a lockfile",
      options: [{ lockfile: true }],
    },
    {
      code: workflow("uses: a/b/pack@verify/v0.5.1"),
      name: "a prefixed exact tag under a lockfile",
      options: [{ lockfile: true }],
    },
    {
      code: workflow(`uses: a/b@${SHA} # v1.2.3`),
      name: "a full SHA with its tag under a lockfile",
      options: [{ lockfile: true }],
    },
    {
      code: workflow(`uses: a/b/.github/workflows/c.yml@${SHA} # v1.2.3`),
      name: "a reusable workflow's full SHA under a lockfile",
      options: [{ lockfile: true }],
    },
    {
      code: workflow("uses: $/actions/setup"),
      name: "a path from the running commit under a lockfile",
      options: [{ lockfile: true }],
    },
    {
      code: workflow("uses: ./.github/actions/setup"),
      name: "a local action under .github",
    },
    { code: workflow("uses: &co {}"), name: "an anchored mapping" },
    ...[
      ["bare", `uses: ${IMAGE}`],
      ["double-quoted", `uses: "${IMAGE}"`],
      ["single-quoted", `uses: '${IMAGE}'`],
      ["with a registry", `uses: docker://ghcr.io/a/b:1.2.3@${DIGEST}`],
      ["with a port", `uses: docker://localhost:5000/a:1@${DIGEST}`],
      ["with a tag that isn't a version", `uses: docker://a:stable@${DIGEST}`],
      ["by `LATEST`, another tag", `uses: docker://alpine:LATEST@${DIGEST}`],
      [
        "by a kit name's registry",
        `uses: docker://ghcr.io/jjloneman/jj-kit:1@${DIGEST}`,
      ],
      [
        "by a name that only starts as the kit's",
        `uses: docker://jjloneman/jj-kitx:1@${DIGEST}`,
      ],
      [
        "by an arch prefix before the kit's",
        `uses: docker://amd64/jjloneman/jj-kit:1@${DIGEST}`,
      ],
      ["with a comment", `uses: ${IMAGE} # alpine 3.20`],
      ["with a tab after the colon", `uses:\t${IMAGE}`],
      ["under another key", `name: x\n        uses: ${IMAGE}`],
    ].flatMap(([name = "", step = ""]) =>
      [false, true].map((isLocked) => ({
        code: workflow(step),
        name: `a digest-pinned image, ${name}${isLocked ? ", locked" : ""}`,
        options: [{ lockfile: isLocked }],
      }))
    ),
    {
      code: workflow(`uses: ${IMAGE} # alpine`).replaceAll("\n", "\r\n"),
      name: "a digest-pinned image with CRLF line endings",
    },
    {
      code: `runs:\n  using: composite\n  steps:\n    - uses: ${IMAGE}\n`,
      name: "a digest-pinned image in an action's steps",
    },
    { code: workflow("run: echo uses"), name: "a step with no uses" },
    {
      code: workflow(`uses: a/b/.github/workflows/c.yml@${SHA} # v1.2.3`),
      name: "a reusable workflow in a dot folder",
    },
    { code: workflow("uses: [a/b@v1]"), name: "a uses that isn't a scalar" },
    { code: "? \n: a/b@v1\n", name: "a pair with an empty key" },
    { code: "!!str : a/b@v1\n", name: "a tag that marks no key" },
  ],
});

describe("pinned-uses", () => {
  test("stops with a config error when turned on for JavaScript", () => {
    // Given - the rule turned on for a JavaScript file
    const linter = new Linter();

    const config = [
      {
        plugins: { local: { rules: { "pinned-uses": PINNED_USES } } },
        rules: { "local/pinned-uses": "error" as const },
      },
    ];

    // When - a JavaScript file is linted

    // Then - ESLint refuses the rule, since it reads YAML only
    expect(() => linter.verify("const x = 1;", config, "x.js")).toThrow(
      "local/pinned-uses"
    );
  });
});
