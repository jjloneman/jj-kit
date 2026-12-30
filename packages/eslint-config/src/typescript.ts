import jsPlugin from "@eslint/js";
import kitPlugin, { PHASE_PATTERN } from "@jjloneman/jj-kit-eslint-plugin";
import stylisticPlugin from "@stylistic/eslint-plugin";
import perfectionistPlugin, {
  type SortImportsOptions,
} from "eslint-plugin-perfectionist";
import tsdocPlugin from "eslint-plugin-tsdoc";
import { configs as tsConfigs, plugin as tsPlugin } from "typescript-eslint";

import type { ConfigWithExtends } from "./config.ts";

/** Auxiliary verbs that open a yes/no question, singular and plural. */
export const DEFAULT_BOOLEAN_PREFIXES: readonly string[] = [
  "are",
  "can",
  "did",
  "does",
  "has",
  "have",
  "is",
  "should",
  "was",
  "were",
  "will",
];

/**
 * The JavaScript files ESLint 10 lints with no `files` naming them, which a
 * main-last glob reaches beside the kit's TypeScript files.
 */
const JAVASCRIPT_FILES: readonly string[] = ["**/*.cjs", "**/*.js", "**/*.mjs"];

/**
 * `perfectionist/sort-modules`' default groups, as of 5.14.0, which a custom
 * group's `groups` list has to restate; a test fails when a bump changes them.
 */
export const MODULE_GROUPS: (string | string[])[] = [
  "declare-enum",
  "export-enum",
  "enum",
  ["declare-interface", "declare-type"],
  ["export-interface", "export-type"],
  ["interface", "type"],
  "declare-class",
  "class",
  "export-class",
  "declare-function",
  "export-function",
  "function",
];

/** A statement kind `@stylistic/padding-line-between-statements` matches. */
export type PaddedStatement =
  | {
      /** Which of the selector's statements to keep: the ones that wrap. */
      lineMode: "multiline";

      /** An ESLint selector that matches the statement's own node. */
      selector: string;
    }
  | string;

/**
 * The statements that take a blank line above and below: every loop, `if`,
 * `switch` and `try`, and a call, an assignment or a value's declaration that
 * wraps.
 *
 * - The selectors match an exported `const`, `let` or `using` and an
 *   `export default` of a value, which open with `export`, so the rule's
 *   `multiline-const` and its like never match them.
 *
 * - One-line declarations stay grouped, and so do functions, classes and
 *   types, which the blank line above a doc comment already spaces.
 */
export const PADDED_STATEMENTS: readonly PaddedStatement[] = [
  "do",
  "for",
  "if",
  "multiline-const",
  "multiline-expression",
  "multiline-let",
  "multiline-using",
  "switch",
  "try",
  "while",
  {
    lineMode: "multiline",
    selector: "ExportDefaultDeclaration:has(> :expression)",
  },
  {
    lineMode: "multiline",
    selector: "ExportNamedDeclaration:has(> VariableDeclaration)",
  },
];

/** One options object of `perfectionist/sort-imports`, as a repo writes it. */
export type SortImportsOption = SortImportsOptions[number];

/**
 * The kit's `sort-imports` options, which a repo's `sortImports` is merged
 * over: perfectionist's own `order` and `type`, and `newlinesInside: "ignore"`
 * so a comment can take the blank line above it inside a group.
 */
const DEFAULT_SORT_IMPORTS_OPTIONS: SortImportsOption = {
  newlinesInside: "ignore",
  order: "asc",
  type: "alphabetical",
};

/** One entry of `createConfig`'s `sortImportsOverrides`. */
export type SortImportsOverride = {
  /**
   * Globs of the files to change, relative to the config file's folder, as
   * ESLint's own `files`; each is narrowed to the kit's TypeScript files.
   */
  files: readonly string[];

  /** The options to change there, merged over the repo's `sortImports`. */
  options: SortImportsOption;
};

/** Both import rules' entries, set to one merged options object. */
export type SortImportsRules = {
  /** The kit's rule that reports a blank line inside an import group. */
  "jj-kit/no-blank-line-in-import-group": ["error", SortImportsOption];

  /** perfectionist's import sort, which groups imports the same way. */
  "perfectionist/sort-imports": ["error", SortImportsOption];
};

/**
 * Merges layers of `sort-imports` options over the kit's defaults, key by key,
 * into the one object both import rules take; each layer wins over the ones
 * before it.
 *
 * - A key set to `undefined` is dropped, so it keeps the value beneath it:
 *   perfectionist 5.14.0 throws on several keys set to `undefined`, such as
 *   `type`, `order` and `groups`, which a config without
 *   `exactOptionalPropertyTypes` can pass.
 *
 * @param layers - the repo's `sortImports`, then any override's `options`.
 * @returns the options both rules take.
 */
export function sortImportsOptions(
  layers: readonly SortImportsOption[]
): SortImportsOption {
  return layers.reduce<SortImportsOption>(
    (merged, layer) => ({
      ...merged,
      ...(Object.fromEntries(
        Object.entries(layer as Record<string, unknown>).filter(
          ([, value]) => value !== undefined
        )
      ) as SortImportsOption),
    }),
    DEFAULT_SORT_IMPORTS_OPTIONS
  );
}

/**
 * Builds both import rules' entries for a config object a repo writes, so the
 * two still agree on where a group ends.
 *
 * - For TypeScript files, `createConfig`'s `sortImportsOverrides` does this
 *   and merges over the repo's `sortImports`; this helper is for what it
 *   can't reach, such as a `.mjs` script, whose imports the kit doesn't sort.
 *
 * - The options are merged over the kit's defaults, not over the repo's own
 *   `sortImports`, which it can't see, so spread that in too to keep it.
 *
 * @param overrides - the options to change for those files.
 * @returns the two rules' entries, to spread into that object's `rules`.
 * @example `rules: { ...sortImportsRules({ ...SORT_IMPORTS, groups }) }`
 */
export function sortImportsRules(
  overrides: SortImportsOption = {}
): SortImportsRules {
  const options = sortImportsOptions([overrides]);

  return {
    "jj-kit/no-blank-line-in-import-group": ["error", options],
    "perfectionist/sort-imports": ["error", options],
  };
}

/**
 * Builds the TypeScript configs: the plugins for every file, the typed presets
 * and the kit's rules for every TypeScript file, then per-glob import options
 * and `main`-last module sorting for scripts.
 *
 * @returns the configs, in the order they apply.
 */
export function typescriptConfigs({
  allowDefaultProject,
  booleanPrefixes,
  files,
  sortImports,
  sortImportsOverrides,
  sortModulesMainLast,
  tsconfigRootDir,
}: {
  /** Files no `tsconfig.json` includes, linted in a default project. */
  allowDefaultProject: readonly string[];

  /** The words a boolean name may open with. */
  booleanPrefixes: readonly string[];

  /** One glob per TypeScript extension, matching at any depth. */
  files: string[];

  /** The repo's `sortImports`, which both import rules take once merged. */
  sortImports: SortImportsOption;

  /** Per-glob import options, each merged over `sortImports`. */
  sortImportsOverrides: readonly SortImportsOverride[];

  /** Globs of scripts whose `main` sorts last. */
  sortModulesMainLast: readonly string[];

  /** The repo's root, which `projectService` resolves projects from. */
  tsconfigRootDir: string;
}): ConfigWithExtends[] {
  // The builder a repo's later config object uses too, so the two can't drift.
  const importRules = sortImportsRules(sortImports);

  const configs: ConfigWithExtends[] = [
    /*
     * The TypeScript object's plugins, registered for every file, so a repo's
     * later config object can turn their rules on for a glob that also
     * reaches a `.mjs` file without ESLint stopping on "Could not find
     * plugin".
     *
     * - A `.json`, `.json5` or `.yaml` file under that glob still stops ESLint
     *   on the kit's own JavaScript rules, which ESLint names; the other
     *   plugins' rules run there, and one that reads lines, not JavaScript,
     *   reports.
     *
     * - Each is the object the TypeScript object registers too, so ESLint
     *   never sees two objects under one key.
     *
     * - Registering a plugin turns none of its rules on, so the files each
     *   rule runs on stay the same.
     */
    {
      name: "jj-kit-eslint-config/plugins",
      plugins: {
        "@stylistic": stylisticPlugin,
        "@typescript-eslint": tsPlugin,
        "jj-kit": kitPlugin,
        perfectionist: perfectionistPlugin,
        tsdoc: tsdocPlugin,
      },
    },

    /*
     * TypeScript, with the full typed presets.
     *
     * - Every linted file must belong to a project, and the project service
     *   resolves one only by walking up to the nearest config named exactly
     *   `tsconfig.json` — so a new top-level directory of `.ts` files must be
     *   added to that config's `include`, or named in `allowDefaultProject`,
     *   or linting it errors.
     *
     * - Typed rules make a file's verdict depend on the types it imports,
     *   which `.eslintcache` can't see: a file whose own content is unchanged
     *   is served from the cache even when an imported type changed underneath
     *   it. Delete `.eslintcache` when a local result looks impossible.
     *
     * - Scoped by `files` through `extends`, so no JS or typed rule ever runs
     *   against JSON and YAML files.
     */
    {
      extends: [
        jsPlugin.configs.recommended,
        tsConfigs.strictTypeChecked,
        tsConfigs.stylisticTypeChecked,
        perfectionistPlugin.configs["recommended-alphabetical"],

        // The kit's own rules, such as `jj-kit/no-dotted-jsdoc-param`, which
        // reports a dotted `@param options.key` no editor tooltip reads.
        kitPlugin.configs.recommended,
      ],
      files,
      languageOptions: {
        parserOptions: {
          projectService: { allowDefaultProject: [...allowDefaultProject] },
          tsconfigRootDir,
        },
      },
      name: "jj-kit-eslint-config/typescript",
      plugins: {
        "@stylistic": stylisticPlugin,
        tsdoc: tsdocPlugin,
      },
      rules: {
        /*
         * A loop, an `if`, a `switch` or a `try`, and a call, an assignment or
         * a value's declaration that wraps, gets a blank line above and below
         * it, and a `return` one above it; one-line declarations stay grouped.
         */
        "@stylistic/padding-line-between-statements": [
          "error",
          { blankLine: "always", next: [...PADDED_STATEMENTS], prev: "*" },
          { blankLine: "always", next: "*", prev: [...PADDED_STATEMENTS] },
          { blankLine: "always", next: "return", prev: "*" },
        ],

        // The stylistic preset defaults to `interface`; the kit prefers
        // `type`.
        "@typescript-eslint/consistent-type-definitions": ["error", "type"],

        // A type imported beside a value from the same module is marked inline,
        // as `import { type A, b }`, so each module is imported once.
        "@typescript-eslint/consistent-type-imports": [
          "error",
          { fixStyle: "inline-type-imports", prefer: "type-imports" },
        ],

        /*
         * A boolean variable or parameter reads as a question: `isEmpty`,
         * `hasKey`, `shouldTrim`, and a module-level constant is
         * `SCREAMING_SNAKE_CASE`.
         *
         * - Destructured bindings are exempt, since their name is the source
         *   object's key and renaming it at the binding site only hides that.
         *
         * - An entry with `types` outranks one without, and among the rest the
         *   one with the most modifiers wins: so each destructured exemption
         *   has a boolean twin to outrank the boolean entry, a boolean
         *   constant keeps the `isX` form, and the module-level exemption
         *   repeats `const` and `global` to outrank the constant entry.
         *
         * - A module-level function is a `function` declaration, as
         *   `func-style` below asks, which this rule doesn't reach; an arrow
         *   bound to a typed constant is named as any other constant.
         */
        "@typescript-eslint/naming-convention": [
          "error",
          {
            format: ["PascalCase"],
            prefix: [...booleanPrefixes],
            selector: ["parameter", "variable"],
            types: ["boolean"],
          },
          {
            format: null,
            modifiers: ["destructured"],
            selector: ["parameter", "variable"],
            types: ["boolean"],
          },
          {
            format: null,
            modifiers: ["destructured"],
            selector: ["parameter", "variable"],
          },
          {
            format: null,
            modifiers: ["const", "destructured", "global"],
            selector: "variable",
            types: ["boolean"],
          },
          {
            format: null,
            modifiers: ["const", "destructured", "global"],
            selector: "variable",
          },
          {
            format: ["UPPER_CASE"],
            modifiers: ["const", "global"],
            selector: "variable",
          },
        ],

        /*
         * An import of types alone is `import type { A }`; autofixable.
         *
         * - `import { type A }` leaves an `import {}` that still loads the
         *   module under `verbatimModuleSyntax`.
         */
        "@typescript-eslint/no-import-type-side-effects": "error",

        // An unused name is kept with a `_` prefix rather than dropped, so a
        // skipped tuple element or parameter still says what it is.
        "@typescript-eslint/no-unused-vars": [
          "error",
          {
            argsIgnorePattern: "^_",
            destructuredArrayIgnorePattern: "^_",
            varsIgnorePattern: "^_",
          },
        ],

        /*
         * Numbers interpolate safely; the rule's worth is catching
         * `undefined`, `null`, and `[object Object]` slipping into a string.
         *
         * - Without this, every number in a template needs a `String()`
         *   wrapper that changes nothing: `${count}` reads the same as
         *   `${String(count)}` and prints the same.
         */
        "@typescript-eslint/restrict-template-expressions": [
          "error",
          { allowNumber: true },
        ],

        // A brace-less guard reads fine until a second statement is added to
        // it, at which point that one runs unconditionally.
        curly: ["error", "all"],

        /*
         * A named function is a `function` declaration; no fix.
         *
         * - A variable with a written type may hold an arrow, as
         *   `const onEvent: Handler = …`, since the type gives the arrow its
         *   parameters, and a `let` that's assigned again can't be a
         *   declaration at all.
         *
         * - It leaves alone an arrow that reads `this`, which a declaration
         *   would rebind.
         */
        "func-style": ["error", "declaration", { allowTypeAnnotation: true }],

        /*
         * A blank line before a comment, unless it's the first thing in its
         * block, object, array, class, type or module.
         *
         * - A comment right under another comment continues it, so needs none.
         *
         * - The kit's rule wraps stylistic's and also lets a comment open a
         *   value or a list, such as after `=`, `(` or an operator, where
         *   Prettier deletes the blank line stylistic's would add.
         */
        "jj-kit/lines-around-comment": [
          "error",
          {
            allowArrayStart: true,
            allowBlockStart: true,
            allowClassStart: true,
            allowEnumStart: true,
            allowInterfaceStart: true,
            allowModuleStart: true,
            allowObjectStart: true,
            allowTypeStart: true,
            beforeBlockComment: true,
            beforeLineComment: true,
          },
        ],

        /*
         * A comment of three lines or more is a starred block, with each
         * phase of a test, such as `// Given - …`, its own comment.
         *
         * - Stylistic's `multiline-comment-style` can't express it: it reports
         *   from two lines, with no threshold, and merges a test's phases.
         */
        "jj-kit/long-comment-block": [
          "error",
          { partitionPattern: PHASE_PATTERN },
        ],

        /*
         * Reports a blank line inside an import group, which `sort-imports`'
         * `newlinesInside: "ignore"` lets through, unless a comment follows it.
         *
         * - It runs `sort-imports` inside it, so it takes the same options and
         *   groups imports the same way; on different options the two rules
         *   disagree on where a group ends, and `--fix` loops between them.
         */
        "jj-kit/no-blank-line-in-import-group":
          importRules["jj-kit/no-blank-line-in-import-group"],

        // A separate `import type` beside a value import of the same module is
        // reported, since `consistent-type-imports` leaves it alone; no fix.
        "no-duplicate-imports": ["error", { allowSeparateTypeImports: false }],

        // `Boolean(value)` over `!!value`, `Number(value)` over `+value`, and
        // `String(value)` over `"" + value`; autofixable.
        "no-implicit-coercion": "error",

        // Rewrite as a named helper whose guards read top to bottom, or a
        // lookup keyed by the discriminant.
        "no-nested-ternary": "error",

        "object-shorthand": ["error", "always"],

        /*
         * A comment between two imports of one group takes the blank line
         * above it that `lines-around-comment` asks for.
         *
         * - perfectionist counts every blank line inside a group, comment or
         *   not, so with its default `newlinesInside: 0` the two rules can't
         *   both pass, and `--fix` loops between them.
         *
         * - Order, group order and the blank line between groups are still
         *   checked; a blank line inside a group with no comment under it is
         *   left to `jj-kit/no-blank-line-in-import-group`, above.
         *
         * - `partitionByComment` would let a comment split the sort, so a
         *   mis-sorted pair across it would pass.
         */
        "perfectionist/sort-imports": importRules["perfectionist/sort-imports"],

        // A named group says what it captured; `match[2]` makes the reader
        // count parentheses.
        "prefer-named-capture-group": "error",

        "tsdoc/syntax": "error",
      },

      /*
       * Every perfectionist rule sorts case-insensitively, so `fallback`
       * sorts before `Options`.
       *
       * - Where an order carries meaning (a `Set`'s iteration order, a module
       *   read top to bottom), disable the rule on that line with a comment
       *   saying why, rather than turning it off here.
       */
      settings: {
        perfectionist: { ignoreCase: true },
      },
    },
  ];

  /*
   * Each entry changes both import rules' options for its globs, merged over
   * the repo's `sortImports`, so the two rules still agree there.
   *
   * - Each glob is narrowed to the kit's TypeScript files, so a glob such as
   *   `scripts/*` that also matches a `.json` file leaves it alone, where
   *   ESLint refuses `jj-kit/no-blank-line-in-import-group`, and a `.mjs` file
   *   keeps the rules off, as the kit leaves them.
   *
   * - One object per entry, named by its index so an ESLint error names it;
   *   a file two entries reach takes the later one's options whole.
   *
   * - An entry with no globs adds nothing, since ESLint refuses an empty
   *   `files`.
   */
  for (const [index, override] of sortImportsOverrides.entries()) {
    if (override.files.length > 0) {
      configs.push({
        files: narrowToFiles({ files, globs: override.files }),
        name: `jj-kit-eslint-config/sort-imports-overrides/${index}`,
        rules: sortImportsRules(
          sortImportsOptions([sortImports, override.options])
        ),
      });
    }
  }

  if (sortModulesMainLast.length > 0) {
    /*
     * A script reads top to bottom as helpers, then the `main` that uses
     * them, then the call that runs it.
     *
     * - Each glob is narrowed to the kit's TypeScript files and ESLint's
     *   default JavaScript files, so a `.mjs` script under `scripts/*` sorts
     *   its modules too, while a `.json` or `.yaml` file beside it is left
     *   alone.
     *
     * - `.jsx` stays out, since ESLint lints it only when a glob names it,
     *   and its default parser stops on JSX; a repo that parses `.jsx` itself
     *   writes its own `sort-modules` object.
     *
     * - `jj-kit/header-comment-spacing` comes along, so a JavaScript script's
     *   header or `// @ts-check` isn't moved below its first function.
     */
    configs.push({
      files: narrowToFiles({
        files: [...files, ...JAVASCRIPT_FILES],
        globs: sortModulesMainLast,
      }),
      name: "jj-kit-eslint-config/main-last",
      rules: {
        "jj-kit/header-comment-spacing": "error",
        "perfectionist/sort-modules": [
          "error",
          {
            customGroups: [
              {
                elementNamePattern: "^main$",
                groupName: "entry-point",
                selector: "function",
              },
            ],
            groups: [...MODULE_GROUPS, "entry-point"],
            type: "alphabetical",
          },
        ],
      },
    });
  }

  return configs;
}

/**
 * Narrows a repo's globs to some file types, pairing each glob with each
 * extension's glob, which ESLint reads as both having to match.
 *
 * @returns the pairs, for a config object's `files`, such as `scripts/*` with
 *   the `.ts` glob, then `scripts/*` with the `.mts` glob.
 */
function narrowToFiles({
  files,
  globs,
}: {
  /** One glob per extension to keep, matching at any depth. */
  files: readonly string[];

  /** The repo's globs, such as `scripts/*`. */
  globs: readonly string[];
}): string[][] {
  return globs.flatMap((glob) => files.map((file) => [glob, file]));
}
