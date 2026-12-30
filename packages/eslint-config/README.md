# @jjloneman/jj-kit-eslint-config

<!-- jj-kit-badges:start -->

[![CI status on main](https://img.shields.io/github/actions/workflow/status/jjloneman/jj-kit/ci.yml?branch=main&label=CI&logo=githubactions&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml?query=branch%3Amain)
[![Test coverage, enforced at 100%](https://img.shields.io/badge/coverage-100%25-brightgreen?logo=vitest&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml?query=branch%3Amain)
[![npm downloads per month](https://img.shields.io/npm/dm/@jjloneman/jj-kit-eslint-config?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-eslint-config)
[![Source on GitHub](https://img.shields.io/badge/GitHub-jjloneman%2Fjj--kit-181717?logo=github&logoColor=white)](https://github.com/jjloneman/jj-kit/tree/main/packages/eslint-config)
[![Last published](https://img.shields.io/npm/last-update/@jjloneman/jj-kit-eslint-config?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-eslint-config)
[![License](https://img.shields.io/npm/l/@jjloneman/jj-kit-eslint-config?logo=opensourceinitiative&logoColor=white)](https://github.com/jjloneman/jj-kit/blob/main/LICENSE)
[![Node.js engine range](https://img.shields.io/node/v/@jjloneman/jj-kit-eslint-config?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![npm version](https://img.shields.io/npm/v/@jjloneman/jj-kit-eslint-config?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-eslint-config)
[![Design decisions in OKF](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2Fjjloneman%2Fjj-kit%2Fmain%2Fdocs%2Fdecisions%2Findex.md&search=okf_version%3A%20%22%28.%2A%29%22&replace=v%241&label=%F0%9F%93%9A%20OKF)](https://github.com/jjloneman/jj-kit/blob/main/docs/decisions/eslint-config.md)
[![ESLint peer range](https://img.shields.io/npm/dependency-version/@jjloneman/jj-kit-eslint-config/peer/eslint?label=peer%20ESLint&logo=eslint&logoColor=white)](https://eslint.org/)
[![TypeScript peer range](https://img.shields.io/npm/dependency-version/@jjloneman/jj-kit-eslint-config/peer/typescript?label=peer%20TypeScript&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Provenance signed](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40jjloneman%2Fjj-kit-eslint-config%2Flatest&search=%22predicateType%22%3A%22https%3A%2F%2Fslsa%5C.dev%2Fprovenance%2Fv%5B0-9%5D%2B%22&replace=signed&label=provenance&color=brightgreen&logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-eslint-config)
[![Types bundled](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40jjloneman%2Fjj-kit-eslint-config%2Flatest&search=%22types%22%3A%22%5B%5E%22%5D%2B%5C.d%5C.%5Bcm%5D%3Fts%22&replace=bundled&label=types&logo=typescript&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-eslint-config)
[![Unpacked size](https://img.shields.io/npm/unpacked-size/@jjloneman/jj-kit-eslint-config?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-eslint-config)

<!-- jj-kit-badges:end -->

- A typed, flat [ESLint](https://eslint.org) config: strict typed TypeScript,
  sorted JSON and YAML keys, comments within 80 columns, multi-key YAML list
  items spaced, GitHub's YAML with a few keys pinned and every job and step
  named with an emoji, and the kit's own rules.
- Part of [jj-kit](https://github.com/jjloneman/jj-kit), my shared repo kit.

## 📖 Table of contents

- [📦 Install](#-install)
- [🔌 Setup](#-setup)
- [⚙️ Options](#️-options)
- [📏 What it turns on](#-what-it-turns-on)

## 📦 Install

- Node 26 or later, ESLint 10.4 or later, the first release whose
  `eslint/config` exports `includeIgnoreFile`, and TypeScript 6.0.
- `jiti`, which ESLint needs to load an `eslint.config.ts`.

```sh
pnpm add --save-dev --save-exact @jjloneman/jj-kit-eslint-config eslint jiti typescript@6.0.x
```

- **`eslint-plugin-tsdoc` pins `@typescript-eslint/utils` to `~8.56.0`**, whose
  peer range stops at TypeScript 5, as of 0.5.4; lift it in
  `pnpm-workspace.yaml` until the plugin widens its range:

```yaml
# eslint-plugin-tsdoc pins `@typescript-eslint/utils` to `~8.56.0`, whose peer
# range stops at TypeScript 5 (as of eslint-plugin-tsdoc 0.5.4).
#
# - Lifting it to the version jj-kit-eslint-config's typescript-eslint uses
#   is safe within the 8.x major, and dedupes the two copies.
#
# - Drop this once the plugin widens its range.
overrides:
  eslint-plugin-tsdoc>@typescript-eslint/utils: 8.73.0
```

## 🔌 Setup

- **Call `createConfig` with the repo's root** in `eslint.config.ts`, and add
  the repo's own config objects after it, which win by order:

```ts
import { createConfig } from "@jjloneman/jj-kit-eslint-config";
import { defineConfig } from "eslint/config";

export default defineConfig(
  createConfig({ tsconfigRootDir: import.meta.dirname, vitest: true }),
  { files: ["scripts/**/*.ts"], rules: { "no-console": "off" } }
);
```

- **Don't register a plugin the config already brings**, such as `perfectionist`
  or `jj-kit`, from another copy, for any file: ESLint refuses two different
  objects under one key.
  - `@typescript-eslint`, `@stylistic`, `tsdoc`, `perfectionist` and `jj-kit`
    are registered for every file, so a later config object turns their rules on
    for any JavaScript file, or TypeScript file the kit lints, with no plugin
    entry; turning one off needs none for any file.
  - Not for a `.json`, `.json5` or `.yaml` file: ESLint refuses the kit's own
    JavaScript rules there with "The following rules do not support the
    language", naming each; `jj-kit/max-comment-length`, which reads YAML and
    JSONC too, is already on there.
  - The other plugins' rules do run there: one that reads JavaScript, such as
    `perfectionist/sort-objects`, finds nothing, but one that reads lines, such
    as `@stylistic/no-trailing-spaces`, reports and fixes JSON and YAML too.
  - Keep a typed `@typescript-eslint` rule to TypeScript files the kit lints,
    since only those get type information.
  - `vitest`, `jsonc` and `yml` are registered for the test, JSON and YAML files
    they lint.
- **Every linted `.ts` file must belong to a project**: the project service
  walks up to the nearest config named exactly `tsconfig.json`, so add a new
  folder to its `include`, or name a loose file in `allowDefaultProject`.
- **The blank line above a comment is `jj-kit/lines-around-comment`'s**, not
  `@stylistic/lines-around-comment`'s, so name the kit's in an `eslint-disable`
  comment or a later config object.
  - It wraps stylistic's and lets a comment open a value or a list, such as
    right after `=`, `(` or an operator, where Prettier deletes the blank line,
    so `lint:fix` and `format` agree.
- **Lint uncached in CI**: `.eslintcache` keys a file by its own content, so a
  typed rule's verdict goes stale when only an imported type changed.

## ⚙️ Options

| Option                 | Default                                         | What it does                                                                                               |
| ---------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `tsconfigRootDir`      | none                                            | **Required.** The repo's root, `import.meta.dirname`; the project service and `.gitignore` resolve from it |
| `allowDefaultProject`  | `[]`                                            | Loose `.ts` files no `tsconfig.json` includes, linted in a default project                                 |
| `booleanPrefixes`      | 11 auxiliary verbs                              | The words a boolean name may open with, such as `is` and `has`                                             |
| `githubYamlKeys`       | the kit's pins                                  | GitHub YAML pins to change, by mapping (`top`, `job`, `step`, `runs`); the others keep the kit's           |
| `ignores`              | `[]`                                            | Extra paths to leave out, beside `.gitignore`'s and `pnpm-lock.yaml`                                       |
| `jsoncFiles`           | `[]`                                            | Extra `.json` files whose tools read comments, linted as JSONC                                             |
| `packageJsonKeys`      | `name`, `version`, `description`                | The keys `package.json` opens with, in order, before the rest alphabetized                                 |
| `sortImports`          | `newlinesInside: "ignore"`, `asc`, alphabetical | `perfectionist/sort-imports` options to change, which `jj-kit/no-blank-line-in-import-group` takes too     |
| `sortImportsOverrides` | `[]`                                            | `{ files, options }` entries: import options for some TypeScript files, merged over `sortImports`          |
| `sortModulesMainLast`  | `[]`                                            | TypeScript and JavaScript scripts whose `main` function sorts last, above the call that runs it            |
| `tsx`                  | `false`                                         | Lints `.tsx` files as TypeScript too, test files included                                                  |
| `vitest`               | `false`                                         | `true` for `*.test.{ts,mts}` files, or the test files' globs                                               |

- `ignores`, `jsoncFiles`, `sortImportsOverrides`' `files`,
  `sortModulesMainLast` and `vitest`'s globs resolve against the config file's
  folder, as ESLint's own `files` do.
- **`sortImports` sets both import rules at once**, since
  `jj-kit/no-blank-line-in-import-group` must take the same options as
  `perfectionist/sort-imports`: on different `groups`, the two disagree on where
  a group ends, and `eslint --fix` loops between them.
  - It's merged key by key over the kit's `newlinesInside: "ignore"`,
    `order: "asc"` and `type: "alphabetical"`, so `{ groups: [...] }` keeps
    them; a key set to `undefined` keeps the kit's.
  - Set import options here, not on either rule: these three beat
    `settings.perfectionist`, since they sit in the rules' options.
  - `newlinesInside` set to a number leaves blank lines inside a group to
    `sort-imports`, so a comment there can't take the blank line
    `lines-around-comment` asks for; `partitionByNewLine` turns the kit rule
    off.
- **`sortImportsOverrides` changes import options for some TypeScript files**:
  each entry's `options` are merged over `sortImports` for its `files`, and both
  import rules take the result.
  - Each glob is narrowed to the kit's TypeScript files, `.tsx` too with `tsx`,
    so `scripts/*` leaves a `.mjs`, `.json` or `.yaml` file beside them as it
    was.
  - The merge is key by key, not deep: an entry restates a key whole, such as
    `groups`, and can't unset one of `sortImports`' keys; restate keys
    perfectionist checks together, such as `customGroups` with `groups`, or
    ESLint stops on perfectionist's error. A key set to `undefined` keeps the
    repo's.
  - A file two entries reach takes the later entry's options whole.
  - Write each glob as ESLint reads `files`: relative, matching files, not
    folders, and never negated, since a `!` pattern matches every other file.

```ts
import { createConfig } from "@jjloneman/jj-kit-eslint-config";

export default createConfig({
  sortImports: { internalPattern: ["^~/"] },
  sortImportsOverrides: [
    {
      files: ["scripts/*"],
      options: { groups: ["value-builtin", "value-external", "unknown"] },
    },
  ],
  tsconfigRootDir: import.meta.dirname,
});
```

- **A later config object that sets both import rules itself**, such as for a
  `.mjs` script, whose imports the kit doesn't sort, spreads
  `sortImportsRules(options)` into its `rules`, which sets both rules to one
  object merged the same way.
  - It sets both to `"error"`; a severity alone, such as `"warn"`, in a later
    object still keeps the options.
  - Setting either rule's options by hand there, without the other, makes the
    two disagree on where a group ends, and `eslint --fix` loops between them.
  - Its options are merged over the kit's defaults rather than the repo's
    `sortImports`, which it can't see, so keep the repo's own in one constant
    and spread it into both.
  - Keep its `files` to JavaScript and TypeScript, as `scripts/*.mjs` does,
    since ESLint refuses `jj-kit/no-blank-line-in-import-group` on a `.json`,
    `.json5` or `.yaml` file.

```ts
import {
  createConfig,
  type SortImportsOption,
  sortImportsRules,
} from "@jjloneman/jj-kit-eslint-config";
import { defineConfig } from "eslint/config";

const SORT_IMPORTS: SortImportsOption = { internalPattern: ["^~/"] };

export default defineConfig(
  createConfig({
    sortImports: SORT_IMPORTS,
    tsconfigRootDir: import.meta.dirname,
  }),
  {
    files: ["scripts/*.mjs"],
    rules: {
      ...sortImportsRules({
        ...SORT_IMPORTS,
        groups: ["value-builtin", "value-external", "unknown"],
      }),
    },
  }
);
```

- **`sortModulesMainLast` sorts a script's `main` function last**, below the
  helpers it calls and above the call that runs it, through
  `perfectionist/sort-modules`' `entry-point` group.
  - Each glob is narrowed to the kit's TypeScript files, `.tsx` too with `tsx`,
    and to `.js`, `.mjs` and `.cjs` files, the JavaScript ESLint lints with no
    `files` naming it, so `scripts/*` leaves a `.json` or `.yaml` file beside
    them as it was.
  - In a JavaScript file it turns `sort-modules` on, which the kit leaves off
    there otherwise, so it sorts the file's other functions and classes too;
    leave out a generated or vendored file under the glob with `ignores`, or
    name the extension, as `scripts/*.ts`.
  - Write each glob as ESLint reads `files`: never negated, since a `!` pattern
    matches every other file, so it would turn `sort-modules` on for every
    `.js`, `.mjs` and `.cjs` file in the repo.
  - A `.jsx`, `.vue` or `.svelte` file stays out: ESLint lints `.jsx` only when
    a glob names it, and its default parser stops on JSX, while the others need
    a parser of their own; a repo that lints them writes its own `sort-modules`
    object.
  - Only a `function main` declaration sorts last; a `const main = () => …`
    arrow, which `func-style` reports in TypeScript, sorts as a variable, which
    `sort-modules` leaves in place.

- **A repo that wires `jsonc/sort-keys` itself** spreads `packageJsonOrder`
  after the severity, since its own options replace the kit's rather than adding
  to them; a partial list silently drops the nested sort or sorts `exports`
  conditions:

```ts
import type { Linter } from "eslint";

import { packageJsonOrder } from "@jjloneman/jj-kit-eslint-config";

const PACKAGE_JSON: Linter.Config = {
  files: ["**/package.json"],
  rules: {
    "jsonc/sort-keys": [
      "error",
      ...packageJsonOrder({ keys: ["name", "private"] }),
    ],
  },
};
```

- **`githubYamlKeys` changes only what it names**:
  `{ step: { first: ["name", "if"] } }` keeps the step's default `last` and
  every other mapping's pins. A repo that wires `yml/sort-keys` itself spreads
  `githubYamlOrder` the same way, and `keyOrder({ first, last })` builds one
  mapping's option:

```ts
import type { Linter } from "eslint";

import { githubYamlOrder } from "@jjloneman/jj-kit-eslint-config";

const GITHUB_YAML: Linter.Config = {
  files: [".github/**/*.{yml,yaml}"],
  rules: {
    "yml/sort-keys": [
      "error",
      ...githubYamlOrder({ step: { first: ["name", "if"] } }),
    ],
  },
};
```

- `allowDefaultProject` matches paths relative to `tsconfigRootDir`, takes no
  `**`, and is read once per process: typescript-eslint keeps one project
  service, built from the first config that lints.

## 📏 What it turns on

- **TypeScript** (`.ts` and `.mts`, plus `.tsx` with `tsx`):
  - `@eslint/js` recommended, typescript-eslint `strictTypeChecked` and
    `stylisticTypeChecked` with the project service, perfectionist
    `recommended-alphabetical` (case-insensitive), `tsdoc/syntax`, and
    [`jj-kit-eslint-plugin`](../eslint-plugin/README.md)'s `recommended`;
  - `type` over `interface`, one import per module with its types marked inline
    (`import { type A, b }`), `curly: all`, `no-implicit-coercion`,
    `no-nested-ternary`, `object-shorthand` and `prefer-named-capture-group`;
  - booleans named as questions, `isEmpty` or `hasKey`, and module constants in
    `SCREAMING_SNAKE_CASE`, with destructured bindings exempt;
  - a named function as a `function` declaration, through `func-style`, unless
    its variable has a written type, as `const onEvent: Handler = …` does;
  - one object over two or more parameters, through
    [`jj-kit/prefer-object-param`](../eslint-plugin/docs/rules/prefer-object-param.md),
    unless something else fixes the function's signature, as `rows.sort(byName)`
    does;
  - an unused name kept with a `_` prefix, and numbers allowed in template
    strings;
  - a blank line before a comment, unless it's first in its block or opens a
    value or a list, through `jj-kit/lines-around-comment`;
  - a blank line above and below each `do`, `for`, `if`, `switch`, `try` and
    `while` statement and each call, assignment, `const`, `let`, `using` or
    `export default` value that wraps, exported or not, and one above a
    `return`, through `@stylistic/padding-line-between-statements`; one-line
    declarations stay grouped, and so do functions, classes and types;
  - a blank line between a file's header comment and its first import, re-export
    or declaration, through `jj-kit/header-comment-spacing`, on in
    `sortModulesMainLast`'s JavaScript scripts too, so perfectionist's sorters
    never move the header down with that statement;
  - a comment of three lines or more as a starred `/* … */` block, through
    `jj-kit/long-comment-block`, with each phase of a test, such as
    `// Given - …`, its own comment;
  - a comment that ends within 80 columns, through `jj-kit/max-comment-length`,
    unless no wrap could bring it there, such as a line holding a long URL; its
    fix wraps only a one-line doc comment, or a lone `//` one, that takes no
    judgment;
  - a regex that ends within 80 columns, through `jj-kit/max-regex-length`,
    whose fix splits a long alternation into one `String.raw` piece per line;
  - `replaceAll` where `.replace` would change only the first line break, quote,
    `&` or other such mark, through `jj-kit/no-first-only-replace`, which has no
    fix, only a suggestion;
  - imports sorted, with a blank line between groups, where a comment inside a
    group takes the blank line above it like any other, through
    `perfectionist/sort-imports`' `newlinesInside: "ignore"`, and any other
    blank line inside a group is reported and deleted by
    `jj-kit/no-blank-line-in-import-group`; `sortImports` changes both rules'
    options at once, and `sortImportsOverrides` does for some files.
- **Vitest**, with `vitest`: `@vitest/eslint-plugin`'s `recommended`, `test`
  over `it`, `vi.mock(import("./x.ts"), …)` over a string path, and
  `expect(value, message)`.
  - Each test marks its phases with comments, such as
    `// Given - a failed entry`, through `jj-kit/test-phase-comments`.
  - A table's title holds `$description`, and each row a `description`, through
    `jj-kit/table-test-description`.
  - Every test and hook sits inside a `describe`, through
    `vitest/require-top-level-describe`.
- **JSON**: keys alphabetized at every level, with comments allowed in
  `tsconfig.json`, `tsconfig.*.json`, `*.jsonc`, `.vscode/*.json`, the root's
  `okf.config.json` and `jsoncFiles`, each ending within 80 columns, through
  `jj-kit/max-comment-length`, as in JSON5.
- **JSON5** (`*.json5`): keys alphabetized at every level, with
  eslint-plugin-jsonc's JSON5 preset, which allows what JSON5 does, such as
  unquoted keys, single quotes and hex numbers, and reports what it doesn't,
  such as a template literal; a `jsoncFiles` glob that reaches a `.json5` file
  leaves it JSON5.
- **`package.json`** and pnpm's `package.json5`: `name`, `version` and
  `description` first, or the `packageJsonKeys` a repo names, then the rest
  alphabetized; `exports`, `imports` and `typesVersions` keep their order at any
  depth, since the first match wins, and arrays are never sorted.
- **YAML**: keys alphabetized, and `jj-kit/multi-key-item-spacing`, so a list
  item that's a mapping with more than one key has a blank line on each side.
  - A comment ends within 80 columns, through `jj-kit/max-comment-length`,
    unless no wrap could bring it there, or it's a tool's directive or a pin's
    trailing tag, such as `uses: <action>@<sha> # vX.Y.Z`.
- **GitHub's YAML** (`.github/**/*.{yml,yaml}`, `action.{yml,yaml}` and
  `actions/*/action.{yml,yaml}`):
  - keys alphabetized, except a few pinned for a reason: identity and the
    conditions on whether it runs first, the long block last;
    - a workflow: `name`, `run-name`, `on` first, `jobs` last;
    - a job: `name`, `needs`, `if` first, `steps` last;
    - a step: `name`, `id`, `if` first, `run` last;
    - an action: `name`, `description` first, `runs` last, and in `runs`,
      `using` first, `steps` last;
    - an issue form: `name`, `description` first, `body` last;
    - [How GitHub YAML keys are ordered](../../docs/decisions/github-yaml-order.md)
      gives each key's reason;
  - `jj-kit/emoji-job-step-names`, so every job's and named step's `name` opens
    with an emoji;
  - [`jj-kit/pinned-uses`](../eslint-plugin/docs/rules/pinned-uses.md), so every
    `uses:` is a `./` or `$/` path inside the repo, a `docker://` image pinned
    by digest, or a full SHA with its `# vX.Y.Z` tag or, for a kit action or
    reusable workflow, its own `# <name>@<x.y.z>` tag;
    - its `lockfile` option also passes an exact tag a workflow lockfile pins,
      such as `@v7.0.1`, though not a reusable workflow call's; `createConfig`
      leaves it off, so a repo that commits `.github/workflows/actions.lock`
      turns it on for its workflows in a config object after `createConfig`'s.
