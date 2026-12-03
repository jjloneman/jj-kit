# @jjloneman/jj-kit-eslint-plugin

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
- [eslint-plugin-yml](https://ota-meshi.github.io/eslint-plugin-yml/) 3.x, an
  optional peer, only for the YAML rules, which run on its `yml/yaml` language.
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
  - `long-comment-block`, `max-regex-length` and `no-dotted-jsdoc-param` read
    JavaScript only: turned on for a file a language plugin parses, such as
    Markdown, either stops ESLint with a config error naming the rule.
  - The YAML rules, `emoji-job-step-names`, `multi-key-item-spacing` and
    `pinned-uses`, read YAML, so `recommended` leaves them out; turn them on for
    your YAML, as [`jj-kit-eslint-config`](../eslint-config/README.md) does.
  - `no-blank-line-in-import-group` needs eslint-plugin-perfectionist and the
    options you give `perfectionist/sort-imports`, so `recommended` leaves it
    out too; turn it on beside `sort-imports`, as `jj-kit-eslint-config` does.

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

| Rule                                                                           | Reports                                                       | In `recommended` | Fixable |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------- | ---------------- | ------- |
| [`emoji-job-step-names`](docs/rules/emoji-job-step-names.md)                   | A GitHub Actions job's or step's `name` with no leading emoji | No               | No      |
| [`long-comment-block`](docs/rules/long-comment-block.md)                       | A comment of three lines or more as stacked `//`              | Yes              | Yes     |
| [`max-regex-length`](docs/rules/max-regex-length.md)                           | A regex that runs past 80 columns                             | Yes              | Yes     |
| [`multi-key-item-spacing`](docs/rules/multi-key-item-spacing.md)               | A multi-key YAML list item with no blank line beside it       | No               | Yes     |
| [`no-blank-line-in-import-group`](docs/rules/no-blank-line-in-import-group.md) | A blank line inside an import group with no comment under it  | No               | Yes     |
| [`no-dotted-jsdoc-param`](docs/rules/no-dotted-jsdoc-param.md)                 | A dotted TSDoc `@param` name                                  | Yes              | No      |
| [`pinned-uses`](docs/rules/pinned-uses.md)                                     | A GitHub Actions `uses:` an upstream can move                 | No               | No      |
