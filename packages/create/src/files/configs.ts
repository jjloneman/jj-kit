import { IGNORE_RULES } from "@jjloneman/jj-kit-doctor";

import type { NewFile, NewRepo } from "./repo.ts";

import { TOOL_VERSIONS } from "../tool-versions.ts";

/** The kit's Prettier config, as it is. */
const PRETTIER = `export { default } from "@jjloneman/jj-kit-prettier-config";
`;

/** What Prettier leaves alone. */
const PRETTIER_IGNORE = `# Generated files that git still tracks. Prettier already reads .gitignore, so
# gitignored paths need no entry here.
CHANGELOG.md
pnpm-lock.yaml
`;

/** The kit's ESLint config, with its Vitest rules on. */
const ESLINT = `import type { Linter } from "eslint";

import { createConfig } from "@jjloneman/jj-kit-eslint-config";

/** jj-kit's shared config, with its Vitest rules on. */
const CONFIG: Linter.Config[] = createConfig({
  tsconfigRootDir: import.meta.dirname,
  vitest: true,
});

export default CONFIG;
`;

/** The kit's Vitest config, which fails under 100% coverage. */
const VITEST = `import type { ViteUserConfig } from "vitest/config";

import { createConfig } from "@jjloneman/jj-kit-vitest-config";

/** The test config: which tests run, and the coverage they must reach. */
const CONFIG: ViteUserConfig = createConfig({
  root: import.meta.dirname,
  sources: ["src/**/*.ts"],
  tests: ["src/**/*.test.ts"],
});

export default CONFIG;
`;

/** The build of a package published to npm, as the kit's own are built. */
const TSDOWN = `import { defineConfig, type UserConfig } from "tsdown";

/** ESM only, for Node 26, with the source beside it for go-to-definition. */
const CONFIG: UserConfig = defineConfig({
  dts: { generator: "tsc", sourcemap: true },
  entry: ["src/index.ts"],
  fixedExtension: false,
  format: "esm",
  platform: "node",
  target: "node26",
});

export default CONFIG;
`;

/** The TypeScript config of code Node runs as it's written. */
const TSCONFIG = `{
  "extends": "@jjloneman/jj-kit-tsconfig/node.json",
  "include": ["*.config.ts", "src"]
}
`;

/** The TypeScript config of a package published to npm. */
const TSCONFIG_NPM = `{
  "extends": [
    "@jjloneman/jj-kit-tsconfig/lib.json",
    "@jjloneman/jj-kit-tsconfig/node.json"
  ],
  "include": ["*.config.ts", "src"]
}
`;

/** pnpm's settings that every repo has. */
const WORKSPACE = `# Supply-chain floor: refuse to install any version younger than 7 days, giving
# the registry time to yank a compromised release before it reaches the
# lockfile.
#
# - Overrides pnpm's built-in 1-day default.
#
# - Value is in minutes.
minimumReleaseAge: 10080

# My own packages skip the floor, so a release is usable the day it ships.
minimumReleaseAgeExclude:
  - "@jjloneman/*"
`;

/** The setting that lets the kit's ESLint config run on TypeScript 6. */
const WORKSPACE_LINT = `
# eslint-plugin-tsdoc pins \`@typescript-eslint/utils\` to \`~8.56.0\`, whose peer
# range stops at TypeScript 5 (as of eslint-plugin-tsdoc 0.5.4).
#
# - Lifting it is safe within the 8.x major.
#
# - Drop this once the plugin widens its range.
overrides:
  eslint-plugin-tsdoc>@typescript-eslint/utils: ${TOOL_VERSIONS["@typescript-eslint/utils"]}
`;

/** pnpm's last setting. */
const WORKSPACE_EXACT = `
# Write exact versions on \`pnpm add\`, so the lockfile is the only thing that
# moves a dependency.
saveExact: true
`;

/**
 * Builds the tools' config files.
 *
 * @param repo - The new repo.
 * @returns The files.
 */
export function buildConfigs(repo: NewRepo): NewFile[] {
  const { hasCode, isPublished } = repo.answers;

  return [
    { path: ".gitignore", text: buildIgnore(repo) },
    { path: ".prettierignore", text: PRETTIER_IGNORE },
    { path: "prettier.config.ts", text: PRETTIER },
    {
      path: "pnpm-workspace.yaml",
      text: `${WORKSPACE}${hasCode ? WORKSPACE_LINT : ""}${WORKSPACE_EXACT}`,
    },
    ...(hasCode
      ? [
          { path: "eslint.config.ts", text: ESLINT },
          {
            path: "tsconfig.json",
            text: isPublished ? TSCONFIG_NPM : TSCONFIG,
          },
          { path: "vitest.config.ts", text: VITEST },
        ]
      : []),
    ...(isPublished ? [{ path: "tsdown.config.ts", text: TSDOWN }] : []),
  ];
}

/**
 * Builds the git hooks, each one line that runs the kit's command.
 *
 * - A repo with no code has no `typecheck` script for the push to run, and no
 *   ESLint for the commit to.
 *
 * @param repo - The new repo.
 * @returns The files.
 */
export function buildHooks({ answers: { hasCode } }: NewRepo): NewFile[] {
  return [
    { command: 'jj-kit-commit-msg "$@"', name: "commit-msg" },
    {
      command: `jj-kit-pre-commit${hasCode ? "" : " --no-eslint"}`,
      name: "pre-commit",
    },
    ...(hasCode ? [{ command: 'jj-kit-pre-push "$@"', name: "pre-push" }] : []),
  ].map(({ command, name }) => ({
    isExecutable: true,
    path: `.githooks/${name}`,
    text: `#!/bin/sh\nexec pnpm exec ${command}\n`,
  }));
}

/**
 * Builds the `.gitignore` from the rules the kit's doctor asks for.
 *
 * @param repo - The new repo.
 * @returns The file's text.
 */
function buildIgnore({ answers: { hasCode, isPublished } }: NewRepo): string {
  const unused = [
    ...(hasCode ? [] : [".eslintcache", "coverage/"]),
    ...(isPublished ? [] : ["dist/"]),
  ];

  return IGNORE_RULES.map(({ name }) => name)
    .filter((name) => !unused.includes(name))
    .map((name) => `${name}\n`)
    .join("");
}
