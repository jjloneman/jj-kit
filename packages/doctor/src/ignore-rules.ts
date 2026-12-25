/** A file or folder every repo it applies to should ignore. */
export type IgnoreRule = {
  /**
   * An everyday name for the file, asked about in the repo's own folders, when
   * the sample is an odd one.
   */
  everyday?: string;

  /** Whether the file holds what its owner would miss, such as settings. */
  isPersonal?: boolean;

  /** The rule as `.gitignore` takes it, a folder's ending in `/`. */
  name: string;

  /**
   * What a package must have for the rule to apply, or nothing for any repo.
   */
  needs?: {
    /** Why the rule doesn't apply to a repo with no such package. */
    reason: string;

    /** The dependencies any one of which will do, or none for any package. */
    tools?: readonly string[];
  };

  /** A path the rule must ignore, from the folder it's in. */
  sample: string;

  /**
   * Where the file turns up: at the repo's root, beside each `package.json`
   * that has what the rule needs, or anywhere.
   */
  scope: "anywhere" | "packages" | "root";
};

/**
 * The ignore rules every repo should have, as far as each applies.
 *
 * - A new one fails `--check` in each repo that lacks it, on the PR that bumps
 *   this package there.
 */
export const IGNORE_RULES: readonly IgnoreRule[] = [
  {
    isPersonal: true,
    name: ".claude/settings.local.json",
    sample: ".claude/settings.local.json",
    scope: "root",
  },
  {
    name: ".claude/worktrees/",
    sample: ".claude/worktrees/sample",
    scope: "root",
  },
  { name: ".DS_Store", sample: ".DS_Store", scope: "anywhere" },
  {
    name: ".eslintcache",
    needs: {
      reason: "no ESLint",
      tools: ["@jjloneman/jj-kit-eslint-config", "eslint"],
    },
    sample: ".eslintcache",
    scope: "packages",
  },
  {
    isPersonal: true,
    name: ".vscode/settings.json",
    sample: ".vscode/settings.json",
    scope: "root",
  },
  {
    everyday: "sample.log",
    name: "*.log",
    needs: { reason: "no package.json" },

    // An odd name, since a line such as `!*sample*` lets in an everyday one.
    sample: "%.log",
    scope: "anywhere",
  },
  {
    name: "coverage/",
    needs: {
      reason: "no test coverage tool",

      // Each writes its reports to `coverage/` unless told otherwise.
      tools: [
        "@vitest/coverage-istanbul",
        "@vitest/coverage-v8",
        "c8",
        "jest",
        "nyc",
      ],
    },
    sample: "coverage/sample",
    scope: "packages",
  },
  {
    name: "dist/",
    needs: {
      reason: "no build tool that writes dist by default",
      tools: [
        "astro",
        "parcel",
        "tsdown",
        "tsup",
        "unbuild",
        "vite",
        "webpack",
      ],
    },
    sample: "dist/sample",
    scope: "packages",
  },
  {
    name: "node_modules/",
    needs: { reason: "no package.json" },
    sample: "node_modules/sample",
    scope: "packages",
  },
];
