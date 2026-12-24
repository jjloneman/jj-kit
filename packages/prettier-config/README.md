# @jjloneman/jj-kit-prettier-config

<!-- jj-kit-badges:start -->

[![CI status on main](https://img.shields.io/github/actions/workflow/status/jjloneman/jj-kit/ci.yml?branch=main&label=CI&logo=githubactions&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml?query=branch%3Amain)
[![Test coverage, enforced at 100%](https://img.shields.io/badge/coverage-100%25-brightgreen?logo=vitest&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml?query=branch%3Amain)
[![npm downloads per month](https://img.shields.io/npm/dm/@jjloneman/jj-kit-prettier-config?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-prettier-config)
[![Source on GitHub](https://img.shields.io/badge/GitHub-jjloneman%2Fjj--kit-181717?logo=github&logoColor=white)](https://github.com/jjloneman/jj-kit/tree/main/packages/prettier-config)
[![Last published](https://img.shields.io/npm/last-update/@jjloneman/jj-kit-prettier-config?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-prettier-config)
[![License](https://img.shields.io/npm/l/@jjloneman/jj-kit-prettier-config?logo=opensourceinitiative&logoColor=white)](https://github.com/jjloneman/jj-kit/blob/main/LICENSE)
[![Node.js engine range](https://img.shields.io/node/v/@jjloneman/jj-kit-prettier-config?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![npm version](https://img.shields.io/npm/v/@jjloneman/jj-kit-prettier-config?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-prettier-config)
[![Design decisions in OKF](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2Fjjloneman%2Fjj-kit%2Fmain%2Fdocs%2Fdecisions%2Findex.md&search=okf_version%3A%20%22%28.%2A%29%22&replace=v%241&label=%F0%9F%93%9A%20OKF)](https://github.com/jjloneman/jj-kit/blob/main/docs/decisions/prettier-config.md)
[![Prettier peer range](https://img.shields.io/npm/dependency-version/@jjloneman/jj-kit-prettier-config/peer/prettier?label=peer%20Prettier&logo=prettier&logoColor=white)](https://prettier.io/)
[![Provenance signed](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40jjloneman%2Fjj-kit-prettier-config%2Flatest&search=%22predicateType%22%3A%22https%3A%2F%2Fslsa%5C.dev%2Fprovenance%2Fv%5B0-9%5D%2B%22&replace=signed&label=provenance&color=brightgreen&logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-prettier-config)
[![Types bundled](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40jjloneman%2Fjj-kit-prettier-config%2Flatest&search=%22types%22%3A%22%5B%5E%22%5D%2B%5C.d%5C.%5Bcm%5D%3Fts%22&replace=bundled&label=types&logo=typescript&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-prettier-config)
[![Unpacked size](https://img.shields.io/npm/unpacked-size/@jjloneman/jj-kit-prettier-config?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-prettier-config)

<!-- jj-kit-badges:end -->

- A shared [Prettier](https://prettier.io) config, plus a variant that parses
  named files as zsh.
- Part of [jj-kit](https://github.com/jjloneman/jj-kit), my shared repo kit.

## 📖 Table of contents

- [📦 Install](#-install)
- [🧩 What it sets](#-what-it-sets)
- [🚀 Use it](#-use-it)
  - [Add your own overrides and plugins](#add-your-own-overrides-and-plugins)
  - [Markdown wrap](#markdown-wrap)
  - [Zsh scripts](#zsh-scripts)
  - [Dockerfiles and other non-shell files](#dockerfiles-and-other-non-shell-files)
- [🚫 Not included](#-not-included)

## 📦 Install

- Node 26 or later, and Prettier 3.6 or later.

```sh
pnpm add --save-dev --save-exact prettier @jjloneman/jj-kit-prettier-config
```

- It brings `prettier-plugin-sh` and `sh-syntax` with it, so delete the repo's
  own copies.

## 🧩 What it sets

| Files                                                                         | Setting                 | Why                                                    |
| ----------------------------------------------------------------------------- | ----------------------- | ------------------------------------------------------ |
| All                                                                           | `trailingComma: "es5"`  | Trailing commas where ES5 allows them                  |
| `.githooks/!(*.*)`                                                            | `parser: "sh"`          | Git hooks have no extension for Prettier to infer from |
| Every file Prettier parses as JSONC, such as `*.jsonc` and `*.code-workspace` | `trailingComma: "none"` | Hand-edited JSONC, kept free of trailing commas        |
| `**/*.md`, except changesets and each `CHANGELOG.md`                          | `proseWrap: "always"`   | Markdown that reads well side by side, like the code   |

- **`prettier-plugin-sh` formats shell scripts**, such as `*.sh`, `.zshrc`,
  husky hooks with no dot in their name, an extensionless script with a shell
  shebang, and the hooks above, as bash.
  - **It formats nothing else.** The plugin also claims ignore files, `.env`,
    `.properties`, `CODEOWNERS`, `.gitattributes`, `hosts`, `.nvmrc`,
    `.node-version`, `.ics`, `.vcf`, pkg-config's `.pc`, `.tm_properties`,
    `jvm.options`, `mocha.opts`, `.rspec`, Dockerfiles, Nushell and Tcsh, which
    its shell printer rewrites or rejects; the base drops those, so Prettier
    skips them like any file it has no parser for.
  - It also drops the files the plugin counts as shell that aren't sh: csh's
    `.cshrc` and `.login`, tmux's `.tmux.conf` and `*.tmux`, `.cgi` and `.fcgi`,
    which are as often Perl or Python, `.flaskenv`, `.bash_history`, and Plan
    9's `rc` scripts.
  - Markdown fences follow suit: a `sh` fence is formatted, a `gitignore`,
    `tmux` or `dockerfile` fence keeps its text.
- **Plain `.json` files, `tsconfig.json` included, need no override**: Prettier
  parses them with its `json` parser, which never prints trailing commas.
- **The plugins are imported modules, not names.** Prettier resolves a plugin
  name from the consumer's folder, where pnpm's strict `node_modules` can't see
  this package's own dependencies.

## 🚀 Use it

- Re-export it from `prettier.config.ts`:

  ```ts
  export { default } from "@jjloneman/jj-kit-prettier-config";
  ```

### Add your own overrides and plugins

- **Spread the base, then add to its `OVERRIDES` and `PLUGINS`**, since setting
  `overrides` or `plugins` replaces the base's:

  ```ts
  import type { Config } from "prettier";

  import BASE, { OVERRIDES, PLUGINS } from "@jjloneman/jj-kit-prettier-config";

  const CONFIG: Config = {
    ...BASE,
    overrides: [
      ...OVERRIDES,
      { files: "legacy/**/*.js", options: { trailingComma: "none" } },
    ],
    plugins: [...PLUGINS, "prettier-plugin-toml"],
  };

  export default CONFIG;
  ```

- **A plugin you install yourself can go by name**, since it's in your own
  `node_modules`.
  - Not `prettier-plugin-sh` itself: Prettier merges every plugin's languages,
    so listing it brings back each file type the base drops.
- **A later override wins** where two match the same file, so put yours after
  `...OVERRIDES`.
- `OVERRIDES` and `PLUGINS` are frozen, each override down to its `options`; the
  default export holds its own copies of both lists.

### Markdown wrap

- **Markdown wraps at `printWidth`**, 80 by default, its frontmatter and `yaml`
  fences included.
  - **Changesets and every `CHANGELOG.md` keep their lines**, so a one-line
    summary stays one changelog entry; `.changeset/README.md` still wraps.
  - The names are case-sensitive: a `changelog.md` wraps.
- **YAML files aren't wrapped**, since `proseWrap` also rewraps YAML's folded
  scalars, and it split a workflow's `concurrency.group` and `run: >-` command
  mid-expression; so set it in an override for Markdown, not at the top level.
- **To leave a folder's Markdown as it is, add a later override:**

  ```ts
  import type { Config } from "prettier";

  import BASE, { OVERRIDES } from "@jjloneman/jj-kit-prettier-config";

  const CONFIG: Config = {
    ...BASE,
    overrides: [
      ...OVERRIDES,
      { files: "skills/**/*.md", options: { proseWrap: "preserve" } },
    ],
  };

  export default CONFIG;
  ```

  - `files: "*.md"` turns the wrap off for the whole repo; after it, an override
    with `proseWrap: "always"` wraps one folder only.
  - A top-level `proseWrap` doesn't turn it off, since an override wins over it.

- **A config that sets `overrides` without `...OVERRIDES` gets no wrap.**
- **With `max_line_length = off` for Markdown in `.editorconfig`**, Prettier has
  no width to wrap at, so it joins each paragraph onto one line; remove that
  line, or turn the wrap off.

### Zsh scripts

- **Name the files to parse as zsh**, since the shell parser reads bash
  otherwise:

  ```ts
  import { createZshConfig } from "@jjloneman/jj-kit-prettier-config/zsh";

  export default createZshConfig({ files: ["bin/*", "lib/*.zsh"] });
  ```

- **It returns the base plus one last override**, so it wins over the base's
  own, such as for a git hook written in zsh.
  - Spread it like the base to add more.
- **The zsh parser doesn't take every zsh construct**: as of 2026-11-28,
  `sh-syntax` 0.7.0 rejects a multi-variable `for k v in …` loop, for one.

### Dockerfiles and other non-shell files

- **Prettier skips them**: `prettier --write .` passes over them, as does the
  kit's pre-commit hook.
- **Naming one on the command line fails** with "No parser could be inferred",
  so a tool that passes Prettier a list of files, such as lint-staged, needs
  `--ignore-unknown` in its Prettier command.
- **To format Dockerfiles anyway, name the plugin's own parser** in an override:

  ```ts
  import type { Config } from "prettier";

  import BASE, { OVERRIDES } from "@jjloneman/jj-kit-prettier-config";

  const CONFIG: Config = {
    ...BASE,
    overrides: [
      ...OVERRIDES,
      {
        files: [
          "Containerfile",
          "Dockerfile",
          "*.containerfile",
          "*.dockerfile",
        ],
        options: { parser: "dockerfile" },
      },
    ],
  };

  export default CONFIG;
  ```

## 🚫 Not included

- **`package.json` key order:** ESLint sorts it in the kit's repos, so this
  config leaves out `prettier-plugin-packagejson`, which would reorder it.
