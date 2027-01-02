import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { parse } from "yaml";

import { EVERYTHING, KINDS, makeRepo } from "../../test/fixture.ts";
import { KIT_PREFIX } from "../kit-versions.ts";
import { buildFiles } from "./build-files.ts";

/** The `package.json` fields these tests read. */
type Manifest = {
  /** What it runs with. */
  dependencies?: Record<string, string>;

  /** What it's built with. */
  devDependencies: Record<string, string>;

  /** What it needs beside it. */
  peerDependencies?: Record<string, string>;

  /** Which of those it can do without. */
  peerDependenciesMeta?: Record<string, object>;
};

/** A workflow's fields these tests read. */
type Workflow = {
  /** Its jobs, by key. */
  jobs: Record<string, { name: string }>;

  /** What starts it. */
  on: Record<string, unknown>;
};

/** The folder that holds each of the kit's packages. */
const PACKAGES = path.join(import.meta.dirname, "../../..");

/**
 * Builds a repo's files.
 *
 * @param answers - What kind it is.
 * @returns Each file's text, by its path.
 */
function build(answers: typeof EVERYTHING): Map<string, string> {
  return new Map(
    buildFiles(makeRepo(answers)).map((file) => [file.path, file.text])
  );
}

describe("buildFiles", () => {
  test.each(KINDS.filter(({ answers }) => answers.isPublic))(
    "requires every job a pull request runs, for $description",
    ({ answers }) => {
      // Given - each job of each workflow a pull request starts
      const files = build(answers);

      const jobs = [...files]
        .filter(([file]) => file.startsWith(".github/workflows/"))
        .map(([, text]) => parse(text) as Workflow)
        .filter(({ on }) => "pull_request" in on)
        .flatMap((workflow) => Object.values(workflow.jobs))
        .map(({ name }) => name);

      // When - the ruleset's checks are listed
      const ruleset = JSON.parse(
        files.get(".github/rulesets/main.json") ?? ""
      ) as {
        rules: {
          parameters?: { required_status_checks?: { context: string }[] };
        }[];
      };

      const required = ruleset.rules
        .flatMap(({ parameters }) => parameters?.required_status_checks ?? [])
        .map(({ context }) => context);

      // Then - neither names one the other lacks, which would block every merge
      expect(required.toSorted()).toEqual(jobs.toSorted());
    }
  );

  test.each(KINDS)(
    "installs what each of the kit's packages needs, for $description",
    ({ answers }) => {
      // Given - what the repo installs
      const { dependencies, devDependencies } = JSON.parse(
        build(answers).get("package.json") ?? ""
      ) as Manifest;

      const installed = Object.keys({ ...dependencies, ...devDependencies });

      // When - each package's own required peers are listed
      const needed = installed
        .filter((name) => name.startsWith(KIT_PREFIX))
        .flatMap((name) => {
          const { peerDependencies = {}, peerDependenciesMeta = {} } =
            JSON.parse(
              readFileSync(
                path.join(
                  PACKAGES,
                  name.slice(KIT_PREFIX.length),
                  "package.json"
                ),
                "utf8"
              )
            ) as Manifest;

          return Object.keys(peerDependencies).filter(
            (peer) => !(peer in peerDependenciesMeta)
          );
        });

      // Then - none is missing, which the tests' own install wouldn't notice
      expect(needed.filter((name) => !installed.includes(name))).toEqual([]);
    }
  );

  test("installs only what a release runs in its job that can push", () => {
    // Given - a repo that isn't published
    const files = build({ ...EVERYTHING, isPublished: false });

    // When - its manifest and release are read
    const { dependencies } = JSON.parse(
      files.get("package.json") ?? ""
    ) as Manifest;

    // Then - the job installs `dependencies`, which hold Changesets alone
    expect(Object.keys(dependencies ?? {})).toEqual([
      "@changesets/cli",
      "@jjloneman/jj-kit-changesets-changelog",
    ]);

    expect(files.get(".github/workflows/release.yml")).toContain(
      "install: root"
    );
  });

  test("lets only a published package's release sign in to npm", () => {
    // Given - the same repo, published and not
    const release = ".github/workflows/release.yml";

    // When - both releases are built
    const published = build(EVERYTHING).get(release);
    const unpublished = build({ ...EVERYTHING, isPublished: false });

    // Then - only the first may ask for npm's token
    expect(published).toContain("id-token: write");
    expect(unpublished.get(release)).not.toContain("id-token");
  });

  test("signs a package's origin only when its source is public", () => {
    // When - a private repo is published
    const manifest = build({ ...EVERYTHING, isPublic: false }).get(
      "package.json"
    );

    // Then - npm isn't asked for a provenance it would refuse
    expect(manifest).not.toContain("provenance");
  });

  test("fetches a private repo's whole history for its changelog", () => {
    // Given - the release of a public and of a private repo
    const release = ".github/workflows/release.yml";

    // When/Then - only the private one's job asks for it
    expect(build(EVERYTHING).get(release)).not.toContain("fetch-depth");

    expect(build({ ...EVERYTHING, isPublic: false }).get(release)).toContain(
      "fetch-depth: 0"
    );
  });

  test("lets git run the hooks, and nothing else", () => {
    // When - the files that may be run are listed
    const executable = buildFiles(makeRepo(EVERYTHING))
      .filter(({ isExecutable }) => isExecutable)
      .map((file) => file.path);

    // Then - they're the three hooks
    expect(executable).toEqual([
      ".githooks/commit-msg",
      ".githooks/pre-commit",
      ".githooks/pre-push",
    ]);
  });
});
