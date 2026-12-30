# @jjloneman/jj-kit-eslint-plugin

<!-- jj-kit-badges:start -->

[![CI status on main](https://img.shields.io/github/actions/workflow/status/jjloneman/jj-kit/ci.yml?branch=main&label=CI&logo=githubactions&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml?query=branch%3Amain)
[![Test coverage, enforced at 100%](https://img.shields.io/badge/coverage-100%25-brightgreen?logo=vitest&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml?query=branch%3Amain)
[![npm downloads per month](https://img.shields.io/npm/dm/@jjloneman/jj-kit-eslint-plugin?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-eslint-plugin)
[![Source on GitHub](https://img.shields.io/badge/GitHub-jjloneman%2Fjj--kit-181717?logo=github&logoColor=white)](https://github.com/jjloneman/jj-kit/tree/main/packages/eslint-plugin)
[![Last published](https://img.shields.io/npm/last-update/@jjloneman/jj-kit-eslint-plugin?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-eslint-plugin)
[![License](https://img.shields.io/npm/l/@jjloneman/jj-kit-eslint-plugin?logo=opensourceinitiative&logoColor=white)](https://github.com/jjloneman/jj-kit/blob/main/LICENSE)
[![Node.js engine range](https://img.shields.io/node/v/@jjloneman/jj-kit-eslint-plugin?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![npm version](https://img.shields.io/npm/v/@jjloneman/jj-kit-eslint-plugin?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-eslint-plugin)
[![Design decisions in OKF](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2Fjjloneman%2Fjj-kit%2Fmain%2Fdocs%2Fdecisions%2Findex.md&search=okf_version%3A%20%22%28.%2A%29%22&replace=v%241&label=%F0%9F%93%9A%20OKF)](https://github.com/jjloneman/jj-kit/blob/main/docs/decisions/eslint-plugin.md)
[![ESLint peer range](https://img.shields.io/npm/dependency-version/@jjloneman/jj-kit-eslint-plugin/peer/eslint?label=peer%20ESLint&logo=eslint&logoColor=white)](https://eslint.org/)
[![Provenance signed](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40jjloneman%2Fjj-kit-eslint-plugin%2Flatest&search=%22predicateType%22%3A%22https%3A%2F%2Fslsa%5C.dev%2Fprovenance%2Fv%5B0-9%5D%2B%22&replace=signed&label=provenance&color=brightgreen&logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-eslint-plugin)
[![Types bundled](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40jjloneman%2Fjj-kit-eslint-plugin%2Flatest&search=%22types%22%3A%22%5B%5E%22%5D%2B%5C.d%5C.%5Bcm%5D%3Fts%22&replace=bundled&label=types&logo=typescript&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-eslint-plugin)
[![Unpacked size](https://img.shields.io/npm/unpacked-size/@jjloneman/jj-kit-eslint-plugin?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-eslint-plugin)

<!-- jj-kit-badges:end -->

- The kit's own [ESLint](https://eslint.org) rules, for flat config, under the
  `jj-kit/` namespace.
- Part of [jj-kit](https://github.com/jjloneman/jj-kit), my shared repo kit.

## 📖 Table of contents

- [📦 Install](#-install)
- [🔌 Setup](#-setup)
- [📏 Rules](#-rules)

## 📦 Install

- Node 26 or later, and ESLint 10.2 or later, the first release that enforces a
  rule's `meta.languages`.
- [eslint-plugin-perfectionist](https://perfectionist.dev) 5.14 or a later 5.x,
  an optional peer, only for `no-blank-line-in-import-group`.
- [`@stylistic/eslint-plugin`](https://eslint.style) 6.0.1 or a later 6.x, an
  optional peer, only for `lines-around-comment`.
- [eslint-plugin-yml](https://ota-meshi.github.io/eslint-plugin-yml/) 3.x, an
  optional peer, only for the YAML rules and `max-comment-length` in YAML, which
  run on its `yml/yaml` language.
- [eslint-plugin-jsonc](https://ota-meshi.github.io/eslint-plugin-jsonc/) 3.4.2
  or a later 3.x, an optional peer, only for `max-comment-length` in JSONC,
  which runs on its `jsonc/x` language.
- It installs
  [`@eslint-community/regexpp`](https://github.com/eslint-community/regexpp),
  the regex parser ESLint itself depends on, at ESLint's own range, for
  `max-regex-length`.

```sh
pnpm add --save-dev --save-exact @jjloneman/jj-kit-eslint-plugin
```

## 🔌 Setup

- **Extend `recommended` beside your own `files`**, which registers the plugin
  as `jj-kit` and turns every rule marked "Yes" under [Rules](#-rules) on as an
  error.
  - It sets no `files` of its own, so it lints whatever you name, `.vue` or
    `.svelte` files included.
  - `header-comment-spacing`, `long-comment-block`, `max-regex-length`,
    `no-dotted-jsdoc-param`, `no-first-only-replace`, `prefer-object-param`,
    `table-test-description` and `test-phase-comments` read JavaScript only, and
    `max-comment-length` JavaScript, YAML and JSONC: turned on for a file
    another language plugin parses, such as Markdown, each stops ESLint with a
    config error naming the rule.
  - The YAML rules, `emoji-job-step-names`, `multi-key-item-spacing` and
    `pinned-uses`, read YAML, so `recommended` leaves them out; turn them on for
    your YAML, as [`jj-kit-eslint-config`](../eslint-config/README.md) does.
  - `no-blank-line-in-import-group` needs eslint-plugin-perfectionist and the
    options you give `perfectionist/sort-imports`, so `recommended` leaves it
    out too; turn it on beside `sort-imports`, as `jj-kit-eslint-config` does.
  - `lines-around-comment` needs `@stylistic/eslint-plugin` and the options you
    give it, so `recommended` leaves it out too; turn it on in place of
    stylistic's own, as `jj-kit-eslint-config` does.
  - `table-test-description` and `test-phase-comments` are for test files, which
    only you can name, so `recommended` leaves them out too; the
    [`table-test-description`](docs/rules/table-test-description.md) and
    [`test-phase-comments`](docs/rules/test-phase-comments.md) pages show how to
    turn each on.

```ts
import kitPlugin from "@jjloneman/jj-kit-eslint-plugin";
import { defineConfig } from "eslint/config";

export default defineConfig({
  extends: [kitPlugin.configs.recommended],
  files: ["**/*.ts"],
});
```

- **Under another namespace**, register the plugin under your own key and extend
  `recommended` by string; `defineConfig` renames its rules to match.
  - `recommended` still registers the plugin as `jj-kit` too, so a repo that
    already has a different plugin under `jj-kit` gets
    `Cannot redefine plugin "jj-kit"`; register the rules by hand from
    `kitPlugin.rules` there instead.

```ts
export default defineConfig({
  extends: ["docs/recommended"],
  files: ["**/*.ts"],
  plugins: { docs: kitPlugin },
});
```

- **One rule on its own** is a named export too:

```ts
import { NO_DOTTED_JSDOC_PARAM } from "@jjloneman/jj-kit-eslint-plugin";
```

- **The YAML rules** go on beside eslint-plugin-yml, whose flat configs parse
  `.yml` and `.yaml` files: `multi-key-item-spacing` for every YAML file, the
  other two for GitHub's:

```ts
export default defineConfig(
  {
    files: ["**/*.{yml,yaml}"],
    plugins: { "jj-kit": kitPlugin },
    rules: { "jj-kit/multi-key-item-spacing": "error" },
  },
  {
    files: [
      ".github/**/*.{yml,yaml}",
      "action.{yml,yaml}",
      "actions/*/action.{yml,yaml}",
    ],
    plugins: { "jj-kit": kitPlugin },
    rules: {
      "jj-kit/emoji-job-step-names": "error",
      "jj-kit/pinned-uses": "error",
    },
  }
);
```

## 📏 Rules

- Each rule's own page, under [`docs/rules/`](docs/rules), says what it reports
  and why, any options, and a failing and a passing example.

| Rule                                                                           | Reports                                                                        | In `recommended` | Fixable |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ | ---------------- | ------- |
| [`emoji-job-step-names`](docs/rules/emoji-job-step-names.md)                   | A GitHub Actions job's or step's `name` with no leading emoji                  | No               | No      |
| [`header-comment-spacing`](docs/rules/header-comment-spacing.md)               | A header right above the file's first import, re-export or declaration         | Yes              | Yes     |
| [`lines-around-comment`](docs/rules/lines-around-comment.md)                   | A comment with no blank line above it, unless it opens a value                 | No               | Yes     |
| [`long-comment-block`](docs/rules/long-comment-block.md)                       | A comment of three lines or more as stacked `//`                               | Yes              | Yes     |
| [`max-comment-length`](docs/rules/max-comment-length.md)                       | A comment that runs past 80 columns, where it could wrap, in JS, YAML or JSONC | Yes              | Yes     |
| [`max-regex-length`](docs/rules/max-regex-length.md)                           | A regex that runs past 80 columns                                              | Yes              | Yes     |
| [`multi-key-item-spacing`](docs/rules/multi-key-item-spacing.md)               | A multi-key YAML list item with no blank line beside it                        | No               | Yes     |
| [`no-blank-line-in-import-group`](docs/rules/no-blank-line-in-import-group.md) | A blank line inside an import group with no comment under it                   | No               | Yes     |
| [`no-dotted-jsdoc-param`](docs/rules/no-dotted-jsdoc-param.md)                 | A dotted TSDoc `@param` name                                                   | Yes              | No      |
| [`no-first-only-replace`](docs/rules/no-first-only-replace.md)                 | A `.replace` that changes only the first of a mark, such as `"\n"` or `"&"`    | Yes              | No      |
| [`pinned-uses`](docs/rules/pinned-uses.md)                                     | A GitHub Actions `uses:` an upstream can move                                  | No               | No      |
| [`prefer-object-param`](docs/rules/prefer-object-param.md)                     | A named function with two or more parameters                                   | Yes              | No      |
| [`table-test-description`](docs/rules/table-test-description.md)               | A table test not named by `$description`, or a row with none                   | No               | No      |
| [`test-phase-comments`](docs/rules/test-phase-comments.md)                     | A test with no `// Given - …`, `// When - …` or `// Then - …` comment          | No               | Yes     |
