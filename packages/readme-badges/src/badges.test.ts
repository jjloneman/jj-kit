import { afterEach, describe, expect, test } from "vitest";

import type { BadgeSet } from "./config.ts";

import {
  contextFor,
  json,
  PACKAGE_MANIFEST,
  removeRepos,
  REPOSITORY_URL,
  ROOT_MANIFEST,
} from "../test/fixture.ts";
import {
  type BadgeContext,
  buildRow,
  readCatalogEntry,
  sortByLabel,
} from "./badges.ts";
import { BadgeError } from "./errors.ts";
import { renderBadge } from "./shields.ts";

/** What a badge's URLs name. */
type BadgeUrls = {
  /** Where it links. */
  link: string | undefined;

  /** The file shields.io fetches, decoded from `url=`. */
  source: null | string;
};

/** The fixture's repository field, for manifests built from scratch. */
const REPOSITORY = { type: "git", url: REPOSITORY_URL };

/** A custom badge. */
const CONTRIBUTORS = {
  alt: "Contributors",
  image: "https://img.shields.io/github/contributors/acme/widget_kit",
  label: "contributors",
  link: "https://github.com/acme/widget_kit/graphs/contributors",
};

/** Every setting both rows take, turned on. */
const OPT_IN_CONFIG: BadgeContext["config"] = {
  codeql: true,
  custom: [CONTRIBUTORS],
  dependencies: true,
  lastCommit: true,
  prettier: true,
  release: true,
  stars: true,
  vscode: true,
};

/** The files the opt-in badges read, beside the default ones. */
const OPT_IN_FILES = {
  ".github/workflows/codeql.yml": "name: CodeQL\n",
  "pnpm-workspace.yaml": "catalog:\n  prettier: 3.10.1\n  typescript: 6.0.3\n",
};

/** A published package with a VS Code range and little else. */
const OPT_IN_MANIFEST = {
  engines: { vscode: "^1.103.0" },
  license: "MIT",
  name: "@acme/widget",
  repository: REPOSITORY,
};

/**
 * Builds a row's labels, in the row's order.
 *
 * @returns The labels.
 */
function labelsOf({
  context,
  set = "package",
}: {
  /** What the badges read. */
  context: BadgeContext;

  /** The set. */
  set?: BadgeSet;
}): string[] {
  return buildRow({ context, set }).map((badge) => badge.label);
}

describe("buildRow", () => {
  afterEach(removeRepos);

  test("writes every package badge, sorted by label, with escaped URLs", () => {
    // Given - a published package with every setting on
    const context = contextFor({
      config: {
        coverage: 95,
        okf: "docs/decisions/widget.md",
        pnpm: true,
        scorecard: true,
        typescript: true,
      },
    });

    // When - its row is built
    const row = buildRow({ context, set: "package" }).map((badge) =>
      renderBadge(badge)
    );

    // Then - every badge is there, in label order, with the repo's names
    expect(row).toEqual([
      "[![CI status on main](https://img.shields.io/github/actions/workflow/status/acme/widget_kit/ci.yml?branch=main&label=CI&logo=githubactions&logoColor=white)](https://github.com/acme/widget_kit/actions/workflows/ci.yml?query=branch%3Amain)",
      "[![Test coverage, enforced at 95%](https://img.shields.io/badge/coverage-95%25-brightgreen?logo=vitest&logoColor=white)](https://github.com/acme/widget_kit/actions/workflows/ci.yml?query=branch%3Amain)",
      "[![npm downloads per month](https://img.shields.io/npm/dm/@acme/widget?logo=npm&logoColor=white)](https://www.npmjs.com/package/@acme/widget)",
      "[![Source on GitHub](https://img.shields.io/badge/GitHub-acme%2Fwidget__kit-181717?logo=github&logoColor=white)](https://github.com/acme/widget_kit/tree/main/packages/widget)",
      "[![Last published](https://img.shields.io/npm/last-update/@acme/widget?logo=npm&logoColor=white)](https://www.npmjs.com/package/@acme/widget)",
      "[![License](https://img.shields.io/npm/l/@acme/widget?logo=opensourceinitiative&logoColor=white)](https://github.com/acme/widget_kit/blob/main/LICENSE)",
      "[![Node.js engine range](https://img.shields.io/node/v/@acme/widget?logo=nodedotjs&logoColor=white)](https://nodejs.org/)",
      "[![npm version](https://img.shields.io/npm/v/@acme/widget?logo=npm&logoColor=white)](https://www.npmjs.com/package/@acme/widget)",
      "[![Design decisions in OKF](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2Facme%2Fwidget_kit%2Fmain%2Fdocs%2Fdecisions%2Findex.md&search=okf_version%3A%20%22%28.%2A%29%22&replace=v%241&label=%F0%9F%93%9A%20OKF)](https://github.com/acme/widget_kit/blob/main/docs/decisions/widget.md)",
      "[![OpenSSF Scorecard](https://img.shields.io/ossf-scorecard/github.com/acme/widget_kit?label=OpenSSF%20Scorecard)](https://scorecard.dev/viewer/?uri=github.com/acme/widget_kit)",
      "[![ESLint peer range](https://img.shields.io/npm/dependency-version/@acme/widget/peer/eslint?label=peer%20ESLint&logo=eslint&logoColor=white)](https://eslint.org/)",
      "[![left-pad peer range](https://img.shields.io/npm/dependency-version/@acme/widget/peer/left-pad?label=peer%20left-pad)](https://www.npmjs.com/package/left-pad)",
      "[![pnpm version widget_kit uses](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2Facme%2Fwidget_kit%2Fmain%2Fpackage.json&search=%22packageManager%22%3A%20%22pnpm%40%28%5B0-9%5D%2B%5C.%5B0-9%5D%2B%5C.%5B0-9%5D%2B%29&replace=%241&label=pnpm&color=F69220&logo=pnpm&logoColor=white)](https://pnpm.io/)",
      "[![Provenance signed](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40acme%2Fwidget%2Flatest&search=%22predicateType%22%3A%22https%3A%2F%2Fslsa%5C.dev%2Fprovenance%2Fv%5B0-9%5D%2B%22&replace=signed&label=provenance&color=brightgreen&logo=npm&logoColor=white)](https://www.npmjs.com/package/@acme/widget)",
      "[![Types bundled](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40acme%2Fwidget%2Flatest&search=%22types%22%3A%22%5B%5E%22%5D%2B%5C.d%5C.%5Bcm%5D%3Fts%22&replace=bundled&label=types&logo=typescript&logoColor=white)](https://www.npmjs.com/package/@acme/widget)",
      "[![TypeScript version widget_kit uses](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2Facme%2Fwidget_kit%2Fmain%2Fpnpm-workspace.yaml&search=%5Cn%20%20typescript%3A%20%28%5B0-9%5D%2B%5C.%5B0-9%5D%2B%5C.%5B0-9%5D%2B%29%5Cn&replace=%241&label=TypeScript&color=3178C6&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)",
      "[![Unpacked size](https://img.shields.io/npm/unpacked-size/@acme/widget?logo=npm&logoColor=white)](https://www.npmjs.com/package/@acme/widget)",
    ]);
  });

  test.each<{
    added: string[];
    config: BadgeContext["config"];
    description: string;
  }>([
    {
      added: ["OpenSSF Scorecard"],
      config: { scorecard: true },
      description: "scorecard alone",
    },
    {
      added: ["TypeScript"],
      config: { typescript: true },
      description: "typescript alone",
    },
    {
      added: [],
      config: { scorecard: false, typescript: false },
      description: "both turned off",
    },
  ])("adds to the package row for $description", ({ added, config }) => {
    // Given - a repo holding what both badges read, its row with no settings
    const plain = labelsOf({ context: contextFor({}) });

    // When - its row is built with the settings
    const labels = labelsOf({ context: contextFor({ config }) });

    // Then - only the badges asked for are added
    expect(labels.filter((label) => !plain.includes(label))).toEqual(added);
  });

  test.each([
    { description: "the catalog", files: {} },
    {
      description: "a dev dependency",
      files: {
        "package.json": json({
          ...ROOT_MANIFEST,
          devDependencies: { typescript: "6.0.3" },
        }),
        "pnpm-workspace.yaml": null,
      },
    },
  ])(
    "shows the repo row's own Scorecard and TypeScript badges, from $description",
    ({ files }) => {
      // Given - a package that asks for both
      const context = contextFor({
        config: { scorecard: true, typescript: true },
        files,
      });

      // When - both rows are built
      const [packageBadges, repoBadges] = (["package", "repo"] as const).map(
        (set) =>
          buildRow({ context, set }).filter((badge) =>
            ["OpenSSF Scorecard", "TypeScript"].includes(badge.label)
          )
      );

      // Then - each has both badges, the same ones
      expect(packageBadges).toHaveLength(2);
      expect(packageBadges).toEqual(repoBadges);
    }
  );

  test("labels the okf badge with okfLabel, sorts by it, and links to a bundle's index", () => {
    // Given - a label of its own, for a badge that links to the whole bundle
    const context = contextFor({
      config: { okf: "docs/decisions/index.md", okfLabel: "📚 decisions" },
    });

    // When - its row is built
    const row = buildRow({ context, set: "package" });
    const okf = row.find((badge) => badge.label === "📚 decisions");

    // Then - the badge shows the label, between CI and downloads
    expect({
      labels: row.slice(0, 3).map((badge) => badge.label),
      okf: okf && renderBadge(okf),
    }).toEqual({
      labels: ["CI", "📚 decisions", "downloads"],
      okf: "[![Design decisions in OKF](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2Facme%2Fwidget_kit%2Fmain%2Fdocs%2Fdecisions%2Findex.md&search=okf_version%3A%20%22%28.%2A%29%22&replace=v%241&label=%F0%9F%93%9A%20decisions)](https://github.com/acme/widget_kit/blob/main/docs/decisions/index.md)",
    });
  });

  test.each<{
    config: BadgeContext["config"];
    description: string;
    line: string;
  }>([
    {
      config: { codeql: true },
      description: "codeql",
      line: "[![CodeQL status on main](https://img.shields.io/github/actions/workflow/status/acme/widget_kit/codeql.yml?branch=main&label=CodeQL&logo=github&logoColor=white)](https://github.com/acme/widget_kit/actions/workflows/codeql.yml?query=branch%3Amain)",
    },
    {
      config: { custom: [CONTRIBUTORS] },
      description: "custom",
      line: "[![Contributors](https://img.shields.io/github/contributors/acme/widget_kit)](https://github.com/acme/widget_kit/graphs/contributors)",
    },
    {
      config: { dependencies: true },
      description: "dependencies",
      line: "[![Runtime dependencies](https://img.shields.io/badge/dependencies-0-brightgreen?logo=npm&logoColor=white)](https://github.com/acme/widget_kit/blob/main/packages/widget/package.json)",
    },
    {
      config: { lastCommit: true },
      description: "lastCommit",
      line: "[![Last commit to main](https://img.shields.io/github/last-commit/acme/widget_kit/main?path=packages%2Fwidget&logo=github&logoColor=white)](https://github.com/acme/widget_kit/commits/main/packages/widget)",
    },
    {
      config: { prettier: true },
      description: "prettier",
      line: "[![Prettier version widget_kit uses](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2Facme%2Fwidget_kit%2Fmain%2Fpnpm-workspace.yaml&search=%5Cn%20%20prettier%3A%20%28%5B0-9%5D%2B%5C.%5B0-9%5D%2B%5C.%5B0-9%5D%2B%29%5Cn&replace=%241&label=Prettier&color=F7B93E&logo=prettier&logoColor=white)](https://prettier.io/)",
    },
    {
      config: { stars: true },
      description: "stars",
      line: "[![GitHub stars](https://img.shields.io/github/stars/acme/widget_kit?style=flat&logo=github&logoColor=white)](https://github.com/acme/widget_kit/stargazers)",
    },
    {
      config: { vscode: true },
      description: "vscode",
      line: "[![VS Code engine range](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Facme%2Fwidget_kit%2Fmain%2Fpackages%2Fwidget%2Fpackage.json&query=%24.engines.vscode&label=VS%20Code&color=0078D4)](https://code.visualstudio.com/)",
    },
  ])("adds only the badge $description asks for", ({ config, line }) => {
    // Given - a package in a folder, whose repo holds what every badge reads
    const base = { files: OPT_IN_FILES, manifest: OPT_IN_MANIFEST };
    const plain = buildRow({ context: contextFor(base), set: "package" });

    // When - its row is built with the setting
    const row = buildRow({
      context: contextFor({ ...base, config }),
      set: "package",
    });

    // Then - that badge is the one line added
    const lines = plain.map((badge) => renderBadge(badge));

    expect(
      row
        .map((badge) => renderBadge(badge))
        .filter((added) => !lines.includes(added))
    ).toEqual([line]);
  });

  test("sorts every opt-in badge into a root package's row", () => {
    // Given - a package at the root with every new setting on
    const context = contextFor({
      config: OPT_IN_CONFIG,
      directory: "",
      files: OPT_IN_FILES,
      manifest: OPT_IN_MANIFEST,
    });

    // When - its row is built
    const row = buildRow({ context, set: "package" });

    /**
     * Finds a badge's link.
     *
     * @param label - the badge's label.
     * @returns the link, or `undefined` with no such badge.
     */
    function linkOf(label: string): string | undefined {
      return row.find((badge) => badge.label === label)?.link;
    }

    // Then - they sort by label, and link to the root
    expect({
      commits: linkOf("last commit"),
      labels: row.map((badge) => badge.label),
      manifest: linkOf("dependencies"),
      releases: linkOf("release"),
    }).toEqual({
      commits: "https://github.com/acme/widget_kit/commits/main",
      labels: [
        "CI",
        "CodeQL",
        "contributors",
        "dependencies",
        "downloads",
        "GitHub",
        "last commit",
        "last updated",
        "license",
        "npm",
        "Prettier",
        "provenance",
        "release",
        "stars",
        "unpacked size",
        "VS Code",
      ],
      manifest: "https://github.com/acme/widget_kit/blob/main/package.json",
      releases: "https://github.com/acme/widget_kit/releases",
    });
  });

  test("puts every opt-in badge in its place in the repo row, custom ones last", () => {
    // Given - a root with every new setting on, and two custom badges
    const context = contextFor({
      config: {
        ...OPT_IN_CONFIG,
        custom: [CONTRIBUTORS, { ...CONTRIBUTORS, label: "a first letter" }],
      },
      directory: "",
      files: OPT_IN_FILES,
      manifest: { ...ROOT_MANIFEST, engines: { node: ">=26", vscode: "^1.0" } },
    });

    // When - its repo row is built
    const row = buildRow({ context, set: "repo" });

    // Then - each is in the record's order, and the manifest's link is relative
    expect({
      labels: row.map((badge) => badge.label),
      manifest: row.find((badge) => badge.label === "dependencies")?.link,
    }).toEqual({
      labels: [
        "CI",
        "CodeQL",
        "license",
        "OpenSSF Scorecard",
        "release",
        "stars",
        "last commit",
        "dependencies",
        "node",
        "pnpm",
        "TypeScript",
        "VS Code",
        "lint",
        "Prettier",
        "tests",
        "contributors",
        "a first letter",
      ],
      manifest: "package.json",
    });
  });

  test("keeps two badges with one label, the kit's own first, and encodes parentheses", () => {
    // Given - custom badges that share a label with the npm badge
    const context = contextFor({
      config: {
        custom: [
          {
            alt: "Second",
            image: "https://img.shields.io/badge/a-(b)-blue",
            label: "NPM",
            link: "https://example.com/(b)",
          },
          { ...CONTRIBUTORS, alt: "Third", label: "npm" },
        ],
      },
    });

    // When - its row is built
    const row = buildRow({ context, set: "package" }).filter(
      (badge) => badge.label.toLowerCase() === "npm"
    );

    // Then - all three are there in order, with no raw parenthesis
    expect({
      alts: row.map((badge) => badge.alt),
      image: row[1]?.image,
      link: row[1]?.link,
    }).toEqual({
      alts: ["npm version", "Second", "Third"],
      image: "https://img.shields.io/badge/a-%28b%29-blue",
      link: "https://example.com/%28b%29",
    });
  });

  test("counts each runtime dependency once, optional ones included", () => {
    // Given - a name in both fields, and one in each
    const context = contextFor({
      config: { dependencies: true },
      manifest: {
        ...PACKAGE_MANIFEST,
        dependencies: { a: "1.0.0", b: "1.0.0" },
        optionalDependencies: { b: "1.0.0", c: "1.0.0" },
      },
    });

    // When - its row is built
    const badge = buildRow({ context, set: "package" }).find(
      ({ label }) => label === "dependencies"
    );

    // Then - it counts three, and isn't green
    expect(badge?.image).toBe(
      "https://img.shields.io/badge/dependencies-3-blue?logo=npm&logoColor=white"
    );
  });

  test("writes every repo badge in the fixed order", () => {
    // Given - the root's own manifest, at the root
    const context = contextFor({ directory: "", manifest: ROOT_MANIFEST });

    // When - its repo row is built
    const row = buildRow({ context, set: "repo" }).map((badge) =>
      renderBadge(badge)
    );

    // Then - every repo badge is there, in the record's order
    expect(row).toEqual([
      "[![CI](https://img.shields.io/github/actions/workflow/status/acme/widget_kit/ci.yml?branch=main&label=CI&logo=githubactions&logoColor=white)](https://github.com/acme/widget_kit/actions/workflows/ci.yml)",
      "[![License: MIT](https://img.shields.io/github/license/acme/widget_kit?logo=opensourceinitiative&logoColor=white)](LICENSE)",
      "[![OpenSSF Scorecard](https://img.shields.io/ossf-scorecard/github.com/acme/widget_kit?label=OpenSSF%20Scorecard)](https://scorecard.dev/viewer/?uri=github.com/acme/widget_kit)",
      "[![Node >=26](https://img.shields.io/badge/node-%3E%3D26-5FA04E?logo=nodedotjs&logoColor=white)](https://nodejs.org/)",
      "[![pnpm version widget_kit uses](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2Facme%2Fwidget_kit%2Fmain%2Fpackage.json&search=%22packageManager%22%3A%20%22pnpm%40%28%5B0-9%5D%2B%5C.%5B0-9%5D%2B%5C.%5B0-9%5D%2B%29&replace=%241&label=pnpm&color=F69220&logo=pnpm&logoColor=white)](https://pnpm.io/)",
      "[![TypeScript version widget_kit uses](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2Facme%2Fwidget_kit%2Fmain%2Fpnpm-workspace.yaml&search=%5Cn%20%20typescript%3A%20%28%5B0-9%5D%2B%5C.%5B0-9%5D%2B%5C.%5B0-9%5D%2B%29%5Cn&replace=%241&label=TypeScript&color=3178C6&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)",
      "[![ESLint](https://img.shields.io/badge/lint-ESLint-4B32C3?logo=eslint&logoColor=white)](https://eslint.org/)",
      "[![Vitest](https://img.shields.io/badge/tests-Vitest-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev/)",
    ]);
  });

  test.each([
    {
      description: "a private package keeps only the badges that skip npm",
      expected: ["CI", "GitHub"],
      manifest: { ...PACKAGE_MANIFEST, private: true },
    },
    {
      config: { scorecard: true, typescript: true },
      description: "a private package shows the repo badges it asks for",
      expected: ["CI", "GitHub", "OpenSSF Scorecard", "TypeScript"],
      manifest: { ...PACKAGE_MANIFEST, private: true },
    },
    {
      description: "a package with no engines, license, peers or types",
      expected: [
        "CI",
        "downloads",
        "GitHub",
        "last updated",
        "npm",
        "provenance",
        "unpacked size",
      ],
      manifest: {
        name: "@acme/widget",
        repository: REPOSITORY,
      },
    },
  ])("$description", ({ config = {}, expected, manifest }) => {
    // Given - a manifest of that shape
    const context = contextFor({ config, manifest });

    // When - its row is built
    const labels = labelsOf({ context });

    // Then - only the badges whose sources exist appear
    expect(labels).toEqual(expected);
  });

  test.each([
    {
      description: "a types condition in exports",
      hasTypes: true,
      manifest: {
        exports: { ".": { default: "./a.js", types: "./a.d.mts" } },
        name: "@acme/widget",
      },
    },
    {
      description: "a declaration under another key",
      hasTypes: false,
      manifest: {
        exports: { "./types": "./index.d.ts", "./x": null },
        name: "@acme/widget",
        types: "./index.js",
      },
    },
  ])("shows types for $description: $hasTypes", ({ hasTypes, manifest }) => {
    // Given - a manifest declaring types that way
    const context = contextFor({ manifest });

    // When - its row is built
    const labels = labelsOf({ context });

    // Then - the types badge appears only for a types key
    expect(labels.includes("types")).toBe(hasTypes);
  });

  test("leaves out the workflow badges and LICENSE links when the files are missing", () => {
    // Given - a repo with no workflows and no LICENSE file
    const files = {
      ".github/workflows/ci.yml": null,
      ".github/workflows/scorecard.yml": null,
      LICENSE: null,
    };

    // When - both rows are built
    const packageLabels = labelsOf({ context: contextFor({ files }) });

    const repoLabels = labelsOf({
      context: contextFor({ directory: "", files, manifest: ROOT_MANIFEST }),
      set: "repo",
    });

    // Then - CI, Scorecard and both license badges are gone
    expect({ packageLabels, repoLabels }).toEqual({
      packageLabels: [
        "downloads",
        "GitHub",
        "last updated",
        "node",
        "npm",
        "peer ESLint",
        "peer left-pad",
        "provenance",
        "types",
        "unpacked size",
      ],
      repoLabels: ["node", "pnpm", "TypeScript", "lint", "tests"],
    });
  });

  test("builds a bare repo row from a root with none of the sources", () => {
    // Given - a root manifest with nothing the repo row reads
    const manifest = { private: true, repository: REPOSITORY };

    const files = {
      ".github/workflows/ci.yml": null,
      ".github/workflows/scorecard.yml": null,
      "package.json": json(manifest),
      "pnpm-workspace.yaml": null,
    };

    // When - its repo row is built
    const labels = labelsOf({
      context: contextFor({ directory: "", files, manifest }),
      set: "repo",
    });

    // Then - it's empty
    expect(labels).toEqual([]);
  });

  test("links a single-package repo's GitHub badge to the repo, and a nested repo row's LICENSE by a relative path", () => {
    // Given - a published root, and a repo row in a nested folder
    const root = contextFor({ directory: "" });

    const nested = contextFor({
      directory: "docs/guide",
      manifest: ROOT_MANIFEST,
    });

    // When - their rows are built
    const github = buildRow({ context: root, set: "package" }).find(
      (badge) => badge.label === "GitHub"
    );

    const license = buildRow({ context: nested, set: "repo" }).find(
      (badge) => badge.label === "license"
    );

    // Then - the links fit where each README sits
    expect({ github: github?.link, license: license?.link }).toEqual({
      github: "https://github.com/acme/widget_kit",
      license: "../../LICENSE",
    });
  });

  test.each([
    {
      description: "the dev dependency when the catalog has no typescript",
      expected:
        "%22typescript%22%3A%20%22%28%5B0-9%5D%2B%5C.%5B0-9%5D%2B%5C.%5B0-9%5D%2B%29%22",
      workspace: "catalog:\n  vitest: 5.0.0\n",
    },
    {
      description: "the dev dependency when the workspace has no catalog",
      expected:
        "%22typescript%22%3A%20%22%28%5B0-9%5D%2B%5C.%5B0-9%5D%2B%5C.%5B0-9%5D%2B%29%22",
      workspace: "packages:\n  - packages/*\n",
    },
    {
      description: "the dev dependency when the catalog ends before it",
      expected:
        "%22typescript%22%3A%20%22%28%5B0-9%5D%2B%5C.%5B0-9%5D%2B%5C.%5B0-9%5D%2B%29%22",
      workspace: "catalog:\n  vitest: 5.0.0\noverrides:\n  typescript: 5.0.0\n",
    },
  ])("reads TypeScript from $description", ({ expected, workspace }) => {
    // Given - a root that pins typescript as a dev dependency
    const manifest = {
      ...ROOT_MANIFEST,
      devDependencies: { typescript: "6.0.3" },
    };

    const context = contextFor({
      directory: "",
      files: {
        "package.json": json(manifest),
        "pnpm-workspace.yaml": workspace,
      },
      manifest,
    });

    // When - its repo row is built
    const typescript = buildRow({ context, set: "repo" }).find(
      (badge) => badge.label === "TypeScript"
    );

    // Then - the badge reads package.json
    expect(typescript?.image).toContain(`package.json&search=${expected}&`);
  });

  test.each([
    {
      description: "a quoted catalog entry",
      files: { "pnpm-workspace.yaml": 'catalog:\n  typescript: "6.0.3"\n' },
      message:
        'pnpm-workspace.yaml: shields.io\'s pattern \\n  typescript: ([0-9]+\\.[0-9]+\\.[0-9]+)\\n reads nothing, not ""6.0.3""; make the catalog\'s entry the file\'s first typescript line indented two spaces, as a plain MAJOR.MINOR.PATCH',
    },
    {
      description: "a catalog entry the pattern reads elsewhere first",
      files: {
        "pnpm-workspace.yaml":
          "overrides:\n  typescript: 5.0.0\ncatalog:\n  typescript: 6.0.3\n",
      },
      message:
        'pnpm-workspace.yaml: shields.io\'s pattern \\n  typescript: ([0-9]+\\.[0-9]+\\.[0-9]+)\\n reads "5.0.0", not "6.0.3"; make the catalog\'s entry the file\'s first typescript line indented two spaces, as a plain MAJOR.MINOR.PATCH',
    },
    {
      description: "a catalog: dev dependency with no catalog entry it reads",
      files: {
        "package.json": json({
          ...ROOT_MANIFEST,
          devDependencies: { typescript: "catalog:" },
        }),
        "pnpm-workspace.yaml": "catalog:  # shared\n    typescript: 6.0.3\n",
      },
      message:
        'package.json: typescript is "catalog:", but pnpm-workspace.yaml has no typescript entry, indented two spaces, in a top-level "catalog:" line\'s block',
    },
    {
      description: "a packageManager with a corepack hash",
      files: {
        "package.json": json({
          ...ROOT_MANIFEST,
          packageManager: "pnpm@12.22.0+sha512.abc",
        }),
      },
      message:
        'package.json: shields.io\'s pattern "packageManager": "pnpm@([0-9]+\\.[0-9]+\\.[0-9]+) reads "12.22.0", not "12.22.0+sha512.abc"; write it as a plain MAJOR.MINOR.PATCH',
    },
  ])("fails on $description", ({ files, message }) => {
    // Given - a root file the remote pattern would misread
    const context = contextFor({
      directory: "",
      files,
      manifest: ROOT_MANIFEST,
    });

    // When - its repo row is built

    // Then - it fails naming the file and the pattern
    expect(() => buildRow({ context, set: "repo" })).toThrow(
      new BadgeError(message)
    );
  });

  test("reads CRLF root files as GitHub serves them, with LF", () => {
    // Given - root files with CRLF line endings
    const context = contextFor({
      directory: "",
      files: {
        "pnpm-workspace.yaml": "catalog:\r\n  typescript: 6.0.3\r\n",
      },
      manifest: ROOT_MANIFEST,
    });

    // When - its repo row is built
    const labels = labelsOf({ context, set: "repo" });

    // Then - the TypeScript badge is there
    expect(labels).toContain("TypeScript");
  });

  test("leaves out the repo pnpm badge when the root pins another package manager", () => {
    // Given - a root pinned to yarn
    const manifest = { ...ROOT_MANIFEST, packageManager: "yarn@4.0.0" };

    const context = contextFor({
      directory: "",
      files: { "package.json": json(manifest) },
      manifest,
    });

    // When - its repo row is built
    const labels = labelsOf({ context, set: "repo" });

    // Then - pnpm isn't in it
    expect(labels).not.toContain("pnpm");
  });

  test.each([
    {
      config: { pnpm: true },
      description: "a pnpm badge with no pnpm pinned",
      files: {
        "package.json": json({
          ...ROOT_MANIFEST,
          packageManager: "yarn@4.0.0",
        }),
      },
      message:
        '"jj-kit.badges.pnpm" needs the root package.json\'s "packageManager" to pin pnpm',
    },
    {
      config: { coverage: 100 },
      description: "a coverage badge with no CI workflow",
      files: { ".github/workflows/ci.yml": null },
      message:
        '"jj-kit.badges.coverage" needs .github/workflows/ci.yml, the CI that enforces the gate',
    },
    {
      config: { scorecard: true },
      description: "a Scorecard badge with no Scorecard workflow",
      files: { ".github/workflows/scorecard.yml": null },
      message:
        '"jj-kit.badges.scorecard" needs .github/workflows/scorecard.yml, the workflow that publishes the score',
    },
    {
      config: { typescript: true },
      description: "a TypeScript badge with no typescript at the root",
      files: {
        "package.json": json({ ...ROOT_MANIFEST, devDependencies: {} }),
        "pnpm-workspace.yaml": null,
      },
      message:
        "\"jj-kit.badges.typescript\" needs typescript in pnpm-workspace.yaml's catalog or the root package.json's devDependencies",
    },
    {
      config: { prettier: true },
      description: "a Prettier badge with no prettier at the root",
      files: {},
      message:
        "\"jj-kit.badges.prettier\" needs prettier in pnpm-workspace.yaml's catalog or the root package.json's devDependencies",
    },
    {
      config: { prettier: true },
      description: "a Prettier version the pattern misreads",
      files: {
        "package.json": json({
          ...ROOT_MANIFEST,
          devDependencies: { prettier: "^3.10.1" },
        }),
      },
      message:
        'package.json: shields.io\'s pattern "prettier": "([0-9]+\\.[0-9]+\\.[0-9]+)" reads nothing, not "^3.10.1"; write it as a plain MAJOR.MINOR.PATCH',
    },
    {
      config: { codeql: true },
      description: "a CodeQL badge with no CodeQL workflow",
      files: {},
      message:
        '"jj-kit.badges.codeql" needs .github/workflows/codeql.yml; GitHub\'s default CodeQL setup has no file, so show it with "jj-kit.badges.custom"',
    },
    {
      config: { release: true },
      description: "a release badge on a README in a folder",
      files: {},
      message:
        "\"jj-kit.badges.release\" needs a README at the repo's root, since the latest release may be another package's",
    },
    {
      config: { vscode: true },
      description: "a VS Code badge with no range",
      files: {},
      message:
        '"jj-kit.badges.vscode" needs a range in the README\'s package.json\'s "engines.vscode"',
    },
    {
      config: { okf: "docs/decisions/missing.md" },
      description: "a record that doesn't exist",
      files: {},
      message:
        '"jj-kit.badges.okf": docs/decisions/missing.md isn\'t a record inside the repo',
    },
    {
      config: { okf: "cafe\u0301\u0000.md" },
      description: "a record path no file can have",
      files: {},
      message:
        '"jj-kit.badges.okf": cafe\u0301\u0000.md isn\'t a record inside the repo',
    },
    {
      config: { okf: "../outside.md" },
      description: "a record outside the repo",
      files: {},
      message:
        '"jj-kit.badges.okf": ../outside.md isn\'t a record inside the repo',
    },
    {
      config: { okf: "/etc/record.md" },
      description: "an absolute record path",
      files: {},
      message:
        '"jj-kit.badges.okf": /etc/record.md isn\'t a record inside the repo',
    },
    {
      config: { okf: "docs\\decisions\\widget.md" },
      description: "a record path written with backslashes",
      files: {},
      message:
        '"jj-kit.badges.okf": docs\\decisions\\widget.md holds a backslash, which GitHub doesn\'t read as a folder separator; write the path with /',
    },
    {
      config: { okf: "notes/widget.md" },
      description: "a record outside okf.bundles",
      files: { "notes/widget.md": "# Widget\n" },
      message: '"jj-kit.badges.okf": notes isn\'t one of okf.bundles',
    },
    {
      config: { okf: "docs/decisions/widget.md" },
      description: "a record outside okf.config.json's bundles",
      files: { "okf.config.json": '{ "bundles": ["notes"] }\n' },
      message:
        "\"jj-kit.badges.okf\": docs/decisions isn't one of okf.config.json's bundles",
    },
    {
      config: { okf: "docs/decisions/widget.md" },
      description: "a broken okf.config.json",
      files: { "okf.config.json": '{ "bundles" ["notes"] }\n' },
      message:
        "okf.config.json: isn't valid JSON (ColonExpected at character 13)",
    },
    {
      config: { okf: "docs/decisions/widget.md" },
      description: "a bundle index with no okf_version",
      files: { "docs/decisions/index.md": "# Decisions\n" },
      message:
        "docs/decisions/index.md: has no okf_version for the badge to read",
    },
  ])("fails on $description", ({ config, files, message }) => {
    // Given - a setting whose source is wrong
    const context = contextFor({ config, files });

    // When - its row is built

    // Then - it fails naming what's missing
    expect(() => buildRow({ context, set: "package" })).toThrow(
      new BadgeError(message)
    );
  });

  test.each<{
    config: BadgeContext["config"];
    description: string;
    manifest: BadgeContext["manifest"];
    message: string;
  }>([
    {
      config: { vscode: true },
      description: "a blank VS Code range",
      manifest: { ...OPT_IN_MANIFEST, engines: { vscode: " " } },
      message:
        '"jj-kit.badges.vscode" needs a range in the README\'s package.json\'s "engines.vscode"',
    },
    {
      config: { vscode: true },
      description: "a manifest with no engines",
      manifest: { name: "@acme/widget", repository: REPOSITORY },
      message:
        '"jj-kit.badges.vscode" needs a range in the README\'s package.json\'s "engines.vscode"',
    },
    {
      config: { dependencies: true },
      description: "dependencies that aren't an object",
      manifest: { ...OPT_IN_MANIFEST, optionalDependencies: ["a"] },
      message:
        '"jj-kit.badges.dependencies" needs the README\'s package.json\'s "optionalDependencies" to be an object',
    },
  ])("fails in both rows on $description", ({ config, manifest, message }) => {
    // Given - a manifest the setting can't read
    const context = contextFor({ config, manifest });

    // When - each row is built

    // Then - both fail naming the field
    for (const set of ["package", "repo"] as const) {
      expect(() => buildRow({ context, set })).toThrow(new BadgeError(message));
    }
  });

  test("reads a record in a repo with no okf.bundles", () => {
    // Given - a root with no okf settings
    const { okf: _okf, ...manifest } = ROOT_MANIFEST;

    const context = contextFor({
      config: { okf: "docs/decisions/widget.md" },
      files: { "package.json": json(manifest) },
    });

    // When - its row is built
    const labels = labelsOf({ context });

    // Then - the OKF badge is there
    expect(labels).toContain("📚 OKF");
  });

  test.each([
    {
      description: "comments, trailing commas and a byte order mark",
      text: '\uFEFF{\n  // why\n  "bundles": ["notes" /* one */,],\n}\n',
    },
    { description: "no bundles", text: "{}\n" },
    { description: "a null config", text: "null\n" },
  ])("reads a record by an okf.config.json with $description", ({ text }) => {
    // Given - the config, beside a package.json that names another bundle
    const context = contextFor({
      config: { okf: "notes/widget.md" },
      files: {
        "notes/index.md": 'okf_version: "0.3"\n',
        "notes/widget.md": "# Widget\n",
        "okf.config.json": text,
      },
    });

    // When - its row is built
    const labels = labelsOf({ context });

    // Then - the OKF badge is there
    expect(labels).toContain("📚 OKF");
  });

  test("reads a bundle okf.bundles names another way, and encodes its link", () => {
    // Given - a bundle written with ./ and a trailing slash, and a record
    // whose name holds a space and a parenthesis
    const context = contextFor({
      config: { okf: "docs/decisions/why (v2).md" },
      files: {
        "docs/decisions/why (v2).md": "# Why\n",
        "package.json": json({
          ...ROOT_MANIFEST,
          okf: { bundles: ["./docs/decisions/"] },
        }),
      },
    });

    // When - its row is built
    const okf = buildRow({ context, set: "package" }).find(
      (badge) => badge.label === "📚 OKF"
    );

    // Then - the badge links to the record, encoded
    expect(okf?.link).toBe(
      "https://github.com/acme/widget_kit/blob/main/docs/decisions/why%20%28v2%29.md"
    );
  });

  test.each([
    {
      description: "with a space",
      directory: "packages/my app",
      encoded: "packages/my%20app",
    },
    { description: "with a #", directory: "C#/app", encoded: "C%23/app" },
  ])("encodes a folder $description in every URL", ({ directory, encoded }) => {
    // Given - a README's folder and a bundle's whose names a URL can't hold
    const context = contextFor({
      config: {
        dependencies: true,
        okf: `${directory}/docs/widget.md`,
        vscode: true,
      },
      directory,
      files: {
        [`${directory}/docs/index.md`]: 'okf_version: "0.2"\n',
        [`${directory}/docs/widget.md`]: "# Widget\n",
        "package.json": json({
          ...ROOT_MANIFEST,
          okf: { bundles: [`${directory}/docs`] },
        }),
      },
      manifest: OPT_IN_MANIFEST,
    });

    // When - its row is built
    const row = buildRow({ context, set: "package" });

    /**
     * Finds a badge's link and the URL its image reads.
     *
     * @param label - the badge's label.
     * @returns both URLs.
     */
    function find(label: string): BadgeUrls {
      const badge = row.find((entry) => entry.label === label);

      return {
        link: badge?.link,
        source: new URL(badge?.image ?? "").searchParams.get("url"),
      };
    }

    // Then - the URL shields.io fetches, once it decodes url=, is encoded
    // once, as each link is
    expect({
      dependencies: find("dependencies").link,
      github: find("GitHub").link,
      okf: find("📚 OKF"),
      vscode: find("VS Code").source,
    }).toEqual({
      dependencies: `https://github.com/acme/widget_kit/blob/main/${encoded}/package.json`,
      github: `https://github.com/acme/widget_kit/tree/main/${encoded}`,
      okf: {
        link: `https://github.com/acme/widget_kit/blob/main/${encoded}/docs/widget.md`,
        source: `https://raw.githubusercontent.com/acme/widget_kit/main/${encoded}/docs/index.md`,
      },
      vscode: `https://raw.githubusercontent.com/acme/widget_kit/main/${encoded}/package.json`,
    });
  });

  test("encodes a folder shields.io takes once in the last commit badge", () => {
    // Given - a README in a folder whose name holds a #
    const context = contextFor({
      config: { lastCommit: true },
      directory: "C#/app",
    });

    // When - its row is built
    const badge = buildRow({ context, set: "package" }).find(
      ({ label }) => label === "last commit"
    );

    // Then - its path= and its link both name the folder
    expect({ image: badge?.image, link: badge?.link }).toEqual({
      image:
        "https://img.shields.io/github/last-commit/acme/widget_kit/main?path=C%23%2Fapp&logo=github&logoColor=white",
      link: "https://github.com/acme/widget_kit/commits/main/C%23/app",
    });
  });

  test.each([{ description: "package" }, { description: "repo" }] as const)(
    "fails in the $description row on a last commit badge in a folder shields.io refuses",
    ({ description: set }) => {
      // Given - a README in a folder whose name holds a space
      const context = contextFor({
        config: { lastCommit: true },
        directory: "packages/my app",
      });

      // When - its row is built

      // Then - it fails naming the folder
      expect(() => buildRow({ context, set })).toThrow(
        new BadgeError(
          `"jj-kit.badges.lastCommit": shields.io's badge refuses the folder name packages/my app; rename the folder, or remove the setting`
        )
      );
    }
  );

  test("encodes a branch shields.io takes in the last commit badge", () => {
    // Given - a root README on a branch whose name holds a + and an @
    const context = {
      ...contextFor({ config: { lastCommit: true }, directory: "" }),
      branch: "next/a+b@1",
    };

    // When - its row is built
    const badge = buildRow({ context, set: "package" }).find(
      ({ label }) => label === "last commit"
    );

    // Then - its route and its link both name the branch, keeping its /
    expect({ image: badge?.image, link: badge?.link }).toEqual({
      image:
        "https://img.shields.io/github/last-commit/acme/widget_kit/next/a%2Bb%401?logo=github&logoColor=white",
      link: "https://github.com/acme/widget_kit/commits/next/a%2Bb%401",
    });
  });

  test.each([{ description: "package" }, { description: "repo" }] as const)(
    "fails in the $description row on a last commit badge on a branch shields.io refuses",
    ({ description: set }) => {
      // Given - a branch whose name holds a #
      const context = {
        ...contextFor({ config: { lastCommit: true } }),
        branch: "release/v1#2",
      };

      // When - its row is built

      // Then - it fails naming the branch
      expect(() => buildRow({ context, set })).toThrow(
        new BadgeError(
          `"jj-kit.badges.lastCommit": shields.io's badge refuses the # in the branch release/v1#2; rename the branch, or remove the setting`
        )
      );
    }
  );

  test("fails on a published package with no name", () => {
    // Given - a manifest with no name
    const context = contextFor({
      manifest: { repository: REPOSITORY },
    });

    // When - its row is built

    // Then - it fails naming the field
    expect(() => buildRow({ context, set: "package" })).toThrow(
      new BadgeError('package.json: has no "name" for the npm badges to read')
    );
  });
});

describe("sortByLabel", () => {
  test("sorts by label, ignoring case and a leading emoji", () => {
    // Given - labels in no order
    const labels = [
      "types",
      "📚 OKF",
      "npm",
      "GitHub",
      "CI",
      "peer ESLint",
      "CI",
    ];

    // When - they're sorted
    const sorted = sortByLabel(labels.map((label) => ({ label }))).map(
      ({ label }) => label
    );

    // Then - they're in the record's order
    expect(sorted).toEqual([
      "CI",
      "CI",
      "GitHub",
      "npm",
      "📚 OKF",
      "peer ESLint",
      "types",
    ]);
  });

  test.each([
    { description: "a flag", emoji: "🇺🇸" },
    { description: "a skin tone", emoji: "👍🏽" },
    { description: "a joined emoji", emoji: "👩‍💻" },
    { description: "a keycap", emoji: "#️⃣" },
    { description: "an emoji with no U+FE0F", emoji: "✔" },
  ])("skips $description", ({ emoji }) => {
    // Given - a label that opens with it, after one that sorts later
    const labels = ["npm", `${emoji} decisions`, "CI"];

    // When - they're sorted
    const sorted = sortByLabel(labels.map((label) => ({ label }))).map(
      ({ label }) => label
    );

    // Then - it sorts by its first letter
    expect(sorted).toEqual(["CI", `${emoji} decisions`, "npm"]);
  });

  test("keeps a label's leading digit, which is no emoji", () => {
    // Given - a label that opens with a digit
    const labels = ["apps", "3 rules"];

    // When - they're sorted
    const sorted = sortByLabel(labels.map((label) => ({ label }))).map(
      ({ label }) => label
    );

    // Then - the digit sorts first
    expect(sorted).toEqual(["3 rules", "apps"]);
  });
});

describe("readCatalogEntry", () => {
  test("reads an entry from the catalog block only", () => {
    // Given - a workspace file with the name in two blocks
    const text =
      "overrides:\n  typescript: 5.0.0\ncatalog:\n  typescript: 6.0.3\n";

    // When - the entry is read
    const entry = readCatalogEntry({ name: "typescript", text });

    // Then - it's the catalog's
    expect(entry).toBe("6.0.3");
  });
});
