import type { Linter } from "eslint";

import { defineConfig, globalIgnores, includeIgnoreFile } from "eslint/config";
import { existsSync } from "node:fs";
import path from "node:path";

import type { ConfigWithExtends } from "./config.ts";
import type { KitEslintOptions } from "./options.ts";

import { jsonConfigs } from "./json.ts";
import { DEFAULT_PACKAGE_JSON_KEYS } from "./package-json.ts";
import { DEFAULT_BOOLEAN_PREFIXES, typescriptConfigs } from "./typescript.ts";
import { vitestConfig } from "./vitest.ts";
import { yamlConfigs } from "./yaml.ts";

/**
 * Builds the kit's flat config for a repo: typed TypeScript, sorted JSON and
 * YAML keys, GitHub's YAML with a few keys pinned first or last, and the kit's
 * own rules.
 *
 * - A repo adds its own rules after it, which win by order:
 *   `defineConfig(createConfig({ tsconfigRootDir }), { rules: { … } })`.
 *
 * @param options - the repo's root, and what it changes from the defaults.
 * @returns the config array, flattened, for `eslint.config.ts` to export.
 */
export function createConfig(options: KitEslintOptions): Linter.Config[] {
  const {
    allowDefaultProject = [],
    booleanPrefixes = DEFAULT_BOOLEAN_PREFIXES,
    githubYamlKeys = {},
    ignores = [],
    jsoncFiles = [],
    packageJsonKeys = DEFAULT_PACKAGE_JSON_KEYS,
    sortImports = {},
    sortImportsOverrides = [],
    sortModulesMainLast = [],
    tsconfigRootDir,
    tsx = false,
    vitest = false,
  } = options;

  const extensions = tsx ? ["ts", "mts", "tsx"] : ["ts", "mts"];
  const gitignore = path.join(tsconfigRootDir, ".gitignore");

  const configs: ConfigWithExtends[] = [
    // Tracked, but rewritten by pnpm on every install.
    globalIgnores(
      ["pnpm-lock.yaml", ...ignores],
      "jj-kit-eslint-config/ignores"
    ),
    ...typescriptConfigs({
      allowDefaultProject,
      booleanPrefixes,
      files: extensions.map((extension) => `**/*.${extension}`),
      sortImports,
      sortImportsOverrides,
      sortModulesMainLast,
      tsconfigRootDir,
    }),
    ...jsonConfigs({ jsoncFiles, packageJsonKeys }),
    ...yamlConfigs(githubYamlKeys),
  ];

  /*
   * ESLint doesn't read `.gitignore` on its own, so load it — one list of
   * ignored paths, which can't drift from git's.
   *
   * - Without it, `eslint .` lints gitignored dotfiles such as a per-user
   *   `.vscode/settings.json`, and `lint:fix` rewrites them.
   *
   * - A repo with no `.gitignore` has nothing to load, and
   *   `includeIgnoreFile` would throw.
   *
   * - `gitignoreResolution` resolves its patterns from the `.gitignore`'s own
   *   folder, as git does, rather than from the config file's, so a
   *   `/dist` there means `tsconfigRootDir`'s `dist`.
   */
  if (existsSync(gitignore)) {
    configs.unshift(
      includeIgnoreFile(gitignore, { gitignoreResolution: true })
    );
  }

  const testFiles =
    vitest === true
      ? extensions.map((extension) => `**/*.test.${extension}`)
      : vitest || [];

  // An empty glob list turns Vitest off, as `false` does: ESLint refuses a
  // config whose `files` is empty.
  if (testFiles.length > 0) {
    configs.push(vitestConfig(testFiles));
  }

  return defineConfig(configs);
}

export type { GithubYamlKeys, KeyPins } from "./github-yaml.ts";

export { DEFAULT_GITHUB_YAML_KEYS, githubYamlOrder } from "./github-yaml.ts";

export type { KeyOrder } from "./key-order.ts";

export { keyOrder } from "./key-order.ts";

export type { KitEslintOptions } from "./options.ts";

export type { PackageJsonSortOption } from "./package-json.ts";

export { DEFAULT_PACKAGE_JSON_KEYS, packageJsonOrder } from "./package-json.ts";

export type {
  SortImportsOption,
  SortImportsOverride,
  SortImportsRules,
} from "./typescript.ts";

export { sortImportsRules } from "./typescript.ts";
