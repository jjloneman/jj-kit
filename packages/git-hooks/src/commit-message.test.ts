import { readFileSync } from "node:fs";
import { isBuiltin } from "node:module";
import path from "node:path";
import { describe, expect, test } from "vitest";

import {
  checkBody,
  checkSubject,
  type CommitSettings,
  DEFAULT_TYPES,
  isGitSubject,
} from "./commit-message.ts";

/** The settings of a repo that sets none. */
const DEFAULTS: CommitSettings = { scopes: undefined, types: DEFAULT_TYPES };

/** The settings of a repo with a list of scopes and types of its own. */
const LISTED: CommitSettings = {
  scopes: ["api", "web"],
  types: new Map([
    ["config", ["🔧"]],
    ["feat", ["✨"]],
  ]),
};

/** What a missing or misplaced space gets. */
const SPACING =
  "put one space after the colon and one after the emoji: " +
  "<type>(<scope>): <emoji> <subject>";

/** What a line with no type or colon gets. */
const SHAPE =
  "write it as <type>(<scope>): <emoji> <subject>, such as " +
  '"feat(api): ✨ add a route"';

describe("checkSubject", () => {
  test.each([
    { description: "a plain subject", subject: "feat(api): ✨ add a route" },
    {
      description: "a breaking change",
      subject: "feat(api)!: ✨ drop a route",
    },
    { description: "a squash suffix", subject: "fix(api): 🔧 mend it (#12)" },
    {
      description: "Renovate's security suffix",
      subject: "chore(deps): ⬆️ bump left from 1.0.0 to 1.0.1 [SECURITY]",
    },
    {
      description: "both suffixes",
      subject: "chore(deps): ⬆️ bump left to 1.0.1 [SECURITY] (#12)",
    },
    {
      description: "the version PR's title",
      subject: "chore(release): 🚀 version packages",
    },
    {
      description: "an emoji in color without its selector",
      subject: "perf(api): ⚡ cache the route",
    },
    {
      description: "letters with no capital form",
      subject: "docs(api): 📝 explain ß and 日本",
    },
    {
      description: "a scope with a dot, a slash and a digit",
      subject: "fix(web/v2.1): 🔧 mend it",
    },
  ])("passes $description", ({ subject }) => {
    // Given - a repo with no settings

    // When - checking the subject
    const problems = checkSubject({ settings: DEFAULTS, subject });

    // Then - there's nothing to change
    expect(problems).toEqual([]);
  });

  test.each(
    [...DEFAULT_TYPES].flatMap(([type, emojis]) =>
      emojis.map((emoji) => ({
        description: `${type} with ${emoji}`,
        emoji,
        type,
      }))
    )
  )("passes $description", ({ emoji, type }) => {
    // Given - a subject with one of the type's own emojis
    const subject = `${type}(api): ${emoji} change a route`;

    // When - checking it
    const problems = checkSubject({ settings: DEFAULTS, subject });

    // Then - there's nothing to change
    expect(problems).toEqual([]);
  });

  test.each([
    {
      description: "no type",
      expected: [SHAPE],
      subject: "Initial commit",
    },
    {
      description: "a space before the type",
      expected: [SHAPE],
      subject: " feat(api): ✨ add a route",
    },
    {
      description: "a space before the scope",
      expected: [SHAPE],
      subject: "feat (api): ✨ add a route",
    },
    {
      description: "an unknown type",
      expected: [
        '"feature" isn\'t a type; use build, chore, ci, docs, feat, fix, ' +
          "perf, refactor, revert, style or test",
      ],
      subject: "feature(api): ✨ add a route",
    },
    {
      description: "a name every object has as a type",
      expected: [
        '"constructor" isn\'t a type; use build, chore, ci, docs, feat, ' +
          "fix, perf, refactor, revert, style or test",
      ],
      subject: "constructor(api): ✨ add a route",
    },
    {
      description: "another type's emoji",
      expected: ["feat takes ✨, not 🧰"],
      subject: "feat(api): 🧰 add a route",
    },
    {
      description: "the wrong emoji for a type with several",
      expected: ["chore takes 🔧, 🧹 or ⬆️, not ✨"],
      subject: "chore(api): ✨ tidy a route",
    },
    {
      description: "the version PR's emoji in another scope",
      expected: ["chore takes 🔧, 🧹 or ⬆️, not 🚀"],
      subject: "chore(api): 🚀 version packages",
    },
    {
      description: "no emoji",
      expected: ["start the subject with the type's emoji: feat takes ✨"],
      subject: "feat(api): add a route",
    },
    {
      description: "a keycap, which the changelog can't read",
      expected: ["start the subject with the type's emoji: feat takes ✨"],
      subject: "feat(api): 1️⃣ add a route",
    },
    {
      description: "nothing after the colon",
      expected: [
        "start the subject with the type's emoji: feat takes ✨",
        "write a subject after the emoji",
      ],
      subject: "feat(api):",
    },
    {
      description: "a shortcode",
      expected: ["write the emoji itself, not :sparkles:: feat takes ✨"],
      subject: "feat(api): :sparkles: add a route",
    },
    {
      description: "an emoji without the selector it needs",
      expected: [
        "the 🏗️ is missing the invisible U+FE0F character that shows it in " +
          "color; copy this one: 🏗️",
      ],
      subject: "refactor(api): \u{1F3D7} split a route",
    },
    {
      description: "no scope",
      expected: ["add a scope after the type, such as feat(api)"],
      subject: "feat: ✨ add a route",
    },
    {
      description: "an empty scope",
      expected: ["add a scope after the type, such as feat(api)"],
      subject: "feat(): ✨ add a route",
    },
    {
      description: "a scope with a capital",
      expected: [
        'write the scope "API" as one lowercase word, such as api or ' +
          "git-hooks",
      ],
      subject: "feat(API): ✨ add a route",
    },
    {
      description: "two scopes",
      expected: [
        'write the scope "api, web" as one lowercase word, such as api or ' +
          "git-hooks",
      ],
      subject: "feat(api, web): ✨ add a route",
    },
    {
      description: "a capital in the subject",
      expected: ['write the subject in lowercase: "add the api"'],
      subject: "feat(api): ✨ Add the API",
    },
    {
      description: "a period at the end",
      expected: ["end the subject with no period"],
      subject: "feat(api): ✨ add a route. (#12)",
    },
    {
      description: "no space after the colon",
      expected: [SPACING],
      subject: "feat(api):✨ add a route",
    },
    {
      description: "no space after the emoji",
      expected: [SPACING],
      subject: "feat(api): ✨add a route",
    },
    {
      description: "two spaces after the emoji",
      expected: [SPACING],
      subject: "feat(api): ✨  add a route",
    },
    {
      description: "nothing after the emoji",
      expected: ["write a subject after the emoji"],
      subject: "feat(api): ✨",
    },
    {
      description: "no space after the colon, and nothing after the emoji",
      expected: [SPACING, "write a subject after the emoji"],
      subject: "feat(api):✨",
    },
    {
      description: "several problems at once",
      expected: [
        "feat takes ✨, not 🧰",
        "add a scope after the type, such as feat(api)",
        'write the subject in lowercase: "add a route."',
        "end the subject with no period",
      ],
      subject: "feat: 🧰 Add a route.",
    },
    {
      description: "a fixup, which a title can't be",
      expected: [SHAPE],
      subject: "fixup! feat(api): ✨ add a route",
    },
    {
      description: "GitHub's own title for a revert",
      expected: [SHAPE],
      subject: 'Revert "feat(api): ✨ add a route"',
    },
  ])("asks for a change to $description", ({ expected, subject }) => {
    // Given - a repo with no settings

    // When - checking the subject
    const problems = checkSubject({ settings: DEFAULTS, subject });

    // Then - each problem says what to write
    expect(problems).toEqual(expected);
  });

  test.each([
    { description: "a listed scope", subject: "feat(web): ✨ add a page" },
    { description: "an added type", subject: "config(api): 🔧 tune it" },
    { description: "Renovate's actions scope", subject: "feat(actions): ✨ a" },
    { description: "Renovate's deps scope", subject: "feat(deps): ✨ a" },
    { description: "Renovate's dev scope", subject: "feat(deps-dev): ✨ a" },
    { description: "okf-tools' scope", subject: "feat(okf): ✨ a" },
    { description: "the release scope", subject: "feat(release): ✨ a" },
    {
      description: "the version PR, with no chore type",
      subject: "chore(release): 🚀 version packages",
    },
    {
      description: "a sign-off, in a folder and a type it doesn't list",
      subject: "docs(Decisions): 📝 verify 1 decision record",
    },
    {
      description: "a revoked sign-off",
      subject: "docs(kb): 📝 revoke sign-off on 2 okf records (#12)",
    },
  ])("passes $description in a repo with settings", ({ subject }) => {
    // Given - a repo that lists its scopes and types

    // When - checking the subject
    const problems = checkSubject({ settings: LISTED, subject });

    // Then - there's nothing to change
    expect(problems).toEqual([]);
  });

  test.each([
    {
      description: "a scope it doesn't list",
      expected: [
        "\"hooks\" isn't one of this repo's scopes: use api or web, or add " +
          "it to jj-kit.commits.scopes in package.json",
      ],
      subject: "feat(hooks): ✨ add a hook",
    },
    {
      description: "a missing scope, naming one of its own",
      expected: ["add a scope after the type, such as feat(api)"],
      subject: "feat: ✨ add a hook",
    },
    {
      description: "a type it dropped",
      expected: ['"docs" isn\'t a type; use config or feat'],
      subject: "docs(api): 📝 verify the records",
    },
  ])("asks for a change to $description", ({ expected, subject }) => {
    // Given - a repo that lists its scopes and types

    // When - checking the subject
    const problems = checkSubject({ settings: LISTED, subject });

    // Then - the problem names the repo's own choices
    expect(problems).toEqual(expected);
  });
});

describe("checkBody", () => {
  test.each([
    { body: "", description: "no body" },
    { body: "\n\n- one\n- two", description: "bullets" },
    {
      body: "\n\n- one\n  more\n\n  - under\n- two",
      description: "indented lines under a bullet",
    },
    { body: "\n\nCloses: #12", description: "a trailer alone" },
    {
      body: "\n\n- one\n\nCloses: #12\n\nCo-Authored-By: A <a@example.com>",
      description: "bullets, then two blocks of trailers",
    },
    {
      body: "\n\n- one\n\nBREAKING CHANGE: the route\n  is gone",
      description: "a breaking change over two lines",
    },
    {
      body: "\n\n- one\n\n(cherry picked from commit 0a1b2c3)",
      description: "the line cherry-pick -x adds",
    },
  ])("passes $description", ({ body }) => {
    // Given - a message with that body
    const message = `feat(api): ✨ add a route${body}`;

    // When - checking its body
    const problems = checkBody(message);

    // Then - there's nothing to change
    expect(problems).toEqual([]);
  });

  test.each([
    { body: "\n\nThis adds it.", description: "prose", stray: "This adds it." },
    {
      body: "\n\nThis adds it.\n\n- one",
      description: "prose before a bullet",
      stray: "This adds it.",
    },
    { body: "\n\n* one", description: "another bullet mark", stray: "* one" },
    {
      body: "\n\n- one\ntwo",
      description: "a second line with no indent",
      stray: "two",
    },
    {
      body: "\n\n  one\n- two",
      description: "an indented line above every bullet",
      stray: "one",
    },
    {
      body: "\n\nNote: this\n\n- one",
      description: "a trailer above the bullets",
      stray: "Note: this",
    },
    {
      body: "\n\nCloses #12",
      description: "a closing word",
      stray: "Closes #12",
    },
  ])("asks for a bullet in place of $description", ({ body, stray }) => {
    // Given - a message with that body
    const message = `feat(api): ✨ add a route${body}`;

    // When - checking its body
    const problems = checkBody(message);

    // Then - it names the first line out of place
    expect(problems).toEqual([
      'start each point of the body with "- ", and indent the lines under ' +
        `it, unlike "${stray}"`,
    ]);
  });

  test("asks for a blank line under the subject", () => {
    // Given - a body right under the subject
    const message = "feat(api): ✨ add a route\n- one";

    // When - checking its body
    const problems = checkBody(message);

    // Then - the blank line is the one problem
    expect(problems).toEqual([
      "leave a blank line between the subject and the body",
    ]);
  });
});

describe("isGitSubject", () => {
  test.each([
    {
      description: "a merged branch",
      message: "Merge branch 'main' into feature/x",
    },
    {
      description: "two merged branches",
      message: "Merge branches 'a' and 'b'",
    },
    { description: "a merged commit", message: "Merge commit '0a1b2c3'" },
    {
      description: "a merged pull request",
      message: "Merge pull request #12 from ada/x",
    },
    {
      description: "a merged remote branch",
      message: "Merge remote-tracking branch 'origin/main'",
    },
    {
      description: "two merged remote branches",
      message: "Merge remote-tracking branches 'origin/a' and 'origin/b'",
    },
    { description: "a merged tag", message: "Merge tag 'v1.0.0'" },
    {
      description: "a reapplied commit",
      message: 'Reapply "feat(api): ✨ add a route"',
    },
    {
      description: "a reverted commit",
      message: 'Revert "feat(api): ✨ add a route"',
    },
    {
      description: "an amend! commit",
      message: "amend! feat(api): ✨ add a route",
    },
    {
      description: "a fixup! commit",
      message: "fixup! feat(api): ✨ add a route",
    },
    {
      description: "a squash! commit",
      message: "squash! feat(api): ✨ add a route",
    },
  ])("is true for $description", ({ message }) => {
    // Given - a subject git writes

    // When - reading it
    const isGits = isGitSubject(message);

    // Then - the convention doesn't apply
    expect(isGits).toBe(true);
  });

  test.each([
    {
      description: "prose about branching",
      message: "Merge branching logic into the api",
    },
    {
      description: "prose about commits",
      message: "Merge commits view into history",
    },
    {
      description: "prose about tagging",
      message: "Merge tagging and release code",
    },
    { description: "prose about a merge", message: "Merge the two routes" },
    { description: "prose about a revert", message: "Revert the route" },
    {
      description: "a squash merge",
      message: "Squashed commit of the following:",
    },
    {
      description: "a conventional subject",
      message: "feat(api): ✨ add a route",
    },
    { description: "prose about a fixup", message: "fixup the route" },
  ])("is false for $description", ({ message }) => {
    // Given - a subject a person writes, or a squash merge's

    // When - reading it
    const isGits = isGitSubject(message);

    // Then - the convention applies
    expect(isGits).toBe(false);
  });
});

describe("the files the pr-title action runs", () => {
  test("import only Node's built-ins and each other", () => {
    // Given - the two files it imports, and what each one imports
    const files = ["commit-message.ts", "commit-settings.ts"];
    const seen = new Set<string>();

    // When - following every relative import from there
    const outside: string[] = [];

    for (const file of files) {
      const text = readFileSync(path.join(import.meta.dirname, file), "utf8");
      seen.add(file);

      for (const match of text.matchAll(/ from "(?<name>[^"]+)";$/gmu)) {
        const name = match.groups?.name ?? "";
        const next = path.basename(name);

        if (!name.startsWith("./")) {
          outside.push(name);
        } else if (!seen.has(next) && !files.includes(next)) {
          files.push(next);
        }
      }
    }

    // Then - the runner, with no `node_modules`, can load them all
    expect([...seen]).toContain("errors.ts");
    expect(outside).toContain("node:fs");
    expect(outside.filter((name) => !isBuiltin(name))).toEqual([]);
  });
});
