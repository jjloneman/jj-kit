import type { GithubYamlKeys } from "./github-yaml.ts";
import type { SortImportsOption, SortImportsOverride } from "./typescript.ts";

/** What a repo passes to `createConfig`; only `tsconfigRootDir` is required. */
export type KitEslintOptions = {
  /**
   * Globs of `.ts` files no `tsconfig.json` includes, linted in a default
   * project instead of stopping typed linting with "not found by the project
   * service"; empty by default.
   *
   * - Passed to typescript-eslint's `projectService.allowDefaultProject`,
   *   which matches paths relative to `tsconfigRootDir`, refuses `**` and a
   *   bare `*`, and stops past 8 matched files.
   *
   * @example `["*.config.ts", "scripts/*.ts"]`
   */
  allowDefaultProject?: readonly string[] | undefined;

  /**
   * The words a boolean variable or parameter may open with, such as `is` in
   * `isEmpty`; okf-tools' eleven auxiliary verbs by default.
   *
   * @example `["can", "has", "is", "should"]`
   */
  booleanPrefixes?: readonly string[] | undefined;

  /**
   * The GitHub YAML pins to change, by mapping: `top`, `job`, `step` or
   * `runs`; a mapping not named keeps the kit's pins, and every key not
   * pinned is alphabetized.
   *
   * - An entry replaces only what it names: `{ step: { first } }` keeps the
   *   step's default `last`.
   *
   * @example `{ step: { first: ["name", "if"] } }`
   */
  githubYamlKeys?: GithubYamlKeys | undefined;

  /**
   * Extra paths to leave out of every lint, beside `.gitignore`'s and
   * `pnpm-lock.yaml`, as globs relative to the config file's folder.
   *
   * @example `["research/**", "src/generated/**"]`
   */
  ignores?: readonly string[] | undefined;

  /**
   * Extra `.json` files whose tools read comments, linted as JSONC beside
   * `tsconfig.json`, `tsconfig.*.json`, `*.jsonc`, `.vscode/*.json` and
   * `okf.config.json`, as globs relative to the config file's folder.
   *
   * @example `["packages/tsconfig/*.json"]`
   */
  jsoncFiles?: readonly string[] | undefined;

  /**
   * The keys `package.json` opens with, in order, before every other key
   * alphabetized; `name`, `version` and `description` by default.
   *
   * - `exports`, `imports` and `typesVersions` keep their order, and nested
   *   objects stay alphabetized, whatever this says.
   *
   * @example `["name", "version", "private", "description"]`
   */
  packageJsonKeys?: readonly string[] | undefined;

  /**
   * The `perfectionist/sort-imports` options to change, which
   * `jj-kit/no-blank-line-in-import-group` takes too, so both rules always
   * agree on where an import group ends.
   *
   * - Merged key by key over the kit's `newlinesInside: "ignore"`,
   *   `order: "asc"` and `type: "alphabetical"`, so `{ groups }` keeps them;
   *   a key set to `undefined` keeps the kit's.
   *
   * @example `{ groups: ["value-builtin", "value-external", "unknown"] }`
   */
  sortImports?: SortImportsOption | undefined;

  /**
   * Import options for some files, each entry's `options` merged key by key
   * over `sortImports` for its `files`, which are narrowed to the kit's
   * TypeScript files; none by default.
   *
   * - Both import rules take each entry's options, so they still agree.
   *
   * - The merge is shallow: an entry restates a key whole, such as `groups`,
   *   and keys perfectionist checks together, such as `customGroups` and
   *   `groups`, are restated together; a key set to `undefined` keeps the
   *   repo's.
   *
   * - A file two entries reach takes the later entry's options whole.
   *
   * @example `[{ files: ["scripts/*"], options: { groups } }]`
   */
  sortImportsOverrides?: readonly SortImportsOverride[] | undefined;

  /**
   * Globs of scripts whose `main` function sorts last in
   * `perfectionist/sort-modules`, just above the call that runs it, rather
   * than among the other functions; none by default.
   *
   * - Each glob is narrowed to the kit's TypeScript files and to `.js`,
   *   `.mjs` and `.cjs` files, where it turns `sort-modules` on, so it sorts
   *   their other functions and classes too.
   *
   * @example `["scripts/*"]`
   */
  sortModulesMainLast?: readonly string[] | undefined;

  /**
   * The repo's root, which `projectService` resolves projects from and
   * `.gitignore` is read from: the config file's `import.meta.dirname`.
   *
   * @example `import.meta.dirname`
   */
  tsconfigRootDir: string;

  /**
   * Whether `.tsx` files are linted as TypeScript too, test files included;
   * `false` by default.
   *
   * @example `true`
   */
  tsx?: boolean | undefined;

  /**
   * Turns on `@vitest/eslint-plugin`, `jj-kit/table-test-description` and
   * `jj-kit/test-phase-comments` for test files: `true` for every `*.test.ts`
   * and `*.test.mts` file (and `*.test.tsx` with `tsx`), or the test files'
   * globs; off by default.
   *
   * @example `true`
   */
  vitest?: boolean | readonly string[] | undefined;
};
