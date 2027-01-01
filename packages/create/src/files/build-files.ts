import type { NewFile, NewRepo } from "./repo.ts";

import { buildConfigs, buildHooks } from "./configs.ts";
import { buildDocs } from "./docs.ts";
import { buildManifest } from "./manifest.ts";
import { buildRuleset, RULESET_PATH } from "./ruleset.ts";
import { buildWorkflows } from "./workflows.ts";

/** The example module, which the repo's own code replaces. */
const GREETING = `/**
 * Greets someone by name; replace this with the repo's own code.
 *
 * @param name - Who to greet.
 * @returns The greeting.
 */
export function greet(name: string): string {
  return \`Hello, \${name}!\`;
}
`;

/** The example module's test. */
const GREETING_TEST = `import { describe, expect, test } from "vitest";

import { greet } from "./greet.ts";

describe("greet", () => {
  test("greets someone by name", () => {
    // When - someone is greeted
    const greeting = greet("Ada");

    // Then - the greeting names them
    expect(greeting).toBe("Hello, Ada!");
  });
});
`;

/**
 * Builds every file of a new repo, in memory.
 *
 * - Each is written as the repo's own formatter and lint leave it, so its
 *   first check changes only what the kit's commands generate: the badge row
 *   and the shared conventions.
 *
 * @param repo - The new repo.
 * @returns The files, none of them written.
 */
export function buildFiles(repo: NewRepo): NewFile[] {
  const { hasCode, isPublic, isPublished } = repo.answers;

  return [
    { path: "package.json", text: buildManifest(repo) },
    ...buildConfigs(repo),
    ...buildHooks(repo),
    ...buildDocs(repo),
    ...buildWorkflows(repo),
    { path: ".changeset/config.json", text: buildChangesets(repo) },
    ...(isPublic ? [{ path: RULESET_PATH, text: buildRuleset(repo) }] : []),
    ...(hasCode
      ? [
          { path: "src/greet.ts", text: GREETING },
          { path: "src/greet.test.ts", text: GREETING_TEST },
        ]
      : []),
    ...(isPublished
      ? [
          {
            path: "src/index.ts",
            text: 'export { greet } from "./greet.ts";\n',
          },
        ]
      : []),
  ];
}

/**
 * Builds Changesets' config.
 *
 * - A repo that isn't published still gets versions and tags, which Changesets
 *   skips for a private package unless told.
 *
 * @param repo - The new repo.
 * @returns The file's text.
 */
function buildChangesets({ answers: { isPublished } }: NewRepo): string {
  return `{
  "access": "${isPublished ? "public" : "restricted"}",
  "baseBranch": "main",
  "changelog": "@jjloneman/jj-kit-changesets-changelog",
  "commit": false,
  "format": false${
    isPublished
      ? ""
      : ',\n  "privatePackages": { "tag": true, "version": true }'
  }
}
`;
}
