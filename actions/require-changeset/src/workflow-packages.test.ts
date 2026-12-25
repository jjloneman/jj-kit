import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

/*
 * Ties each reusable workflow's package, `workflows/<name>/package.json`, to
 * the workflow file it versions, `.github/workflows/<name>.yml`.
 *
 * - The pin rule's name check and the Renovate preset both read the workflow's
 *   tag as `<basename>@<version>`, so the package's `name` must be the file's
 *   basename, and the file must be `.yml`, as the pin form requires.
 *
 * - The package must claim the file in its `jj-kit.ships`, or
 *   `require-changeset` maps a Renovate bump of it to no package.
 *
 * - An action or kit package of the same name would share its
 *   `<name>@<version>` tags, which the preset's two managers would then cross.
 *
 * - It lives here, beside the claim mapping it relies on, since Vitest runs
 *   only the `actions/*` and `packages/*` projects.
 */

/** A repo's files, as the check reads them. */
type Repo = {
  /** Every other workspace package's or action's `name`. */
  otherNames: readonly string[];

  /** Each `.github/workflows/` file's name, such as `scorecard.yml`. */
  workflowFiles: readonly string[];

  /** Each workflow package's folder name and parsed manifest. */
  workflowPackages: readonly WorkflowPackage[];
};

/** One `workflows/<folder>/package.json`. */
type WorkflowPackage = {
  /** The folder's name under `workflows/`. */
  folder: string;

  /** The parsed manifest. */
  manifest: Record<string, unknown>;
};

/** The workspace folders other than `workflows/`, which hold the rest. */
const OTHER_FOLDERS = ["actions", "packages"] as const;

/**
 * Lists a folder's entries from the repo's root.
 *
 * @param folder - the folder's path from the repo's root.
 * @returns the names of its entries.
 */
function readRepoFolder(folder: string): string[] {
  return readdirSync(new URL(`../../../${folder}/`, import.meta.url));
}

/**
 * Reads a JSON file from the repo's root, three folders up from this one.
 *
 * @param file - the file's path from the repo's root.
 * @returns the parsed file.
 */
function readRepoJson(file: string): Record<string, unknown> {
  return JSON.parse(
    readFileSync(new URL(`../../../${file}`, import.meta.url), "utf8")
  ) as Record<string, unknown>;
}

/**
 * Lists the package folders directly in a folder from the repo's root, as the
 * workspace's `<folder>/*` glob finds them: each subfolder with a
 * `package.json`, so a stray file, such as Finder's `.DS_Store`, is skipped.
 *
 * @param folder - the folder's path from the repo's root.
 * @returns the names of its package folders.
 */
function readRepoPackageFolders(folder: string): string[] {
  const root = new URL(`../../../${folder}/`, import.meta.url);

  return readdirSync(root, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        existsSync(new URL(`${entry.name}/package.json`, root))
    )
    .map((entry) => entry.name);
}

/**
 * Lists what's wrong with the repo's workflow packages.
 *
 * @param repo - the repo's files.
 * @returns one message per problem, empty when every package is tied.
 */
function workflowPackageProblems(repo: Repo): string[] {
  return repo.workflowPackages.flatMap(({ folder, manifest }) => {
    const { name } = manifest;
    const file = `${folder}.yml`;
    const problems: string[] = [];
    const kit = manifest["jj-kit"];

    const ships =
      typeof kit === "object" && kit !== null && "ships" in kit
        ? kit.ships
        : undefined;

    if (name !== folder) {
      problems.push(`workflows/${folder} is named ${String(name)}`);
    }

    if (!repo.workflowFiles.includes(file)) {
      problems.push(`workflows/${folder} has no .github/workflows/${file}`);
    }

    if (repo.workflowFiles.includes(`${folder}.yaml`)) {
      problems.push(`workflows/${folder} has a .yaml twin`);
    }

    if (
      JSON.stringify(ships) !== JSON.stringify([`.github/workflows/${file}`])
    ) {
      problems.push(
        `workflows/${folder} doesn't claim .github/workflows/${file}`
      );
    }

    if (repo.otherNames.includes(folder)) {
      problems.push(`workflows/${folder} shares its name with another package`);
    }

    return problems;
  });
}

/** A tied package, which each failing case below breaks one way. */
const TIED: WorkflowPackage = {
  folder: "scan",
  manifest: {
    "jj-kit": { ships: [".github/workflows/scan.yml"] },
    name: "scan",
  },
};

describe("workflowPackageProblems", () => {
  test.each([
    {
      description: "a package named after another file",
      expected: "workflows/scan is named other",
      repo: {
        otherNames: [],
        workflowFiles: ["scan.yml"],
        workflowPackages: [
          { ...TIED, manifest: { ...TIED.manifest, name: "other" } },
        ],
      },
    },
    {
      description: "a package with no workflow file",
      expected: "workflows/scan has no .github/workflows/scan.yml",
      repo: { otherNames: [], workflowFiles: [], workflowPackages: [TIED] },
    },
    {
      description: "a .yaml twin",
      expected: "workflows/scan has a .yaml twin",
      repo: {
        otherNames: [],
        workflowFiles: ["scan.yaml", "scan.yml"],
        workflowPackages: [TIED],
      },
    },
    {
      description: "a package that claims nothing",
      expected: "workflows/scan doesn't claim .github/workflows/scan.yml",
      repo: {
        otherNames: [],
        workflowFiles: ["scan.yml"],
        workflowPackages: [{ ...TIED, manifest: { name: "scan" } }],
      },
    },
    {
      description: "a name an action already uses",
      expected: "workflows/scan shares its name with another package",
      repo: {
        otherNames: ["scan"],
        workflowFiles: ["scan.yml"],
        workflowPackages: [TIED],
      },
    },
  ])("finds $description", ({ expected, repo }) => {
    // Given - a repo whose one workflow package is broken one way

    // When - its packages are checked
    const problems = workflowPackageProblems(repo);

    // Then - that one problem is named
    expect(problems).toStrictEqual([expected]);
  });

  test("finds nothing wrong with jj-kit's own workflow packages", () => {
    // Given - the repo's workflow files and every workspace package
    const workflowPackages = readRepoPackageFolders("workflows").map(
      (folder) => ({
        folder,
        manifest: readRepoJson(`workflows/${folder}/package.json`),
      })
    );

    const otherNames = OTHER_FOLDERS.flatMap((parent) =>
      readRepoPackageFolders(parent).map((folder) =>
        String(readRepoJson(`${parent}/${folder}/package.json`).name)
      )
    );

    // When - its packages are checked
    const problems = workflowPackageProblems({
      otherNames,
      workflowFiles: readRepoFolder(".github/workflows"),
      workflowPackages,
    });

    // Then - every package is tied to its file, and at least one exists
    expect(workflowPackages.length).toBeGreaterThan(0);
    expect(problems).toStrictEqual([]);
  });
});
