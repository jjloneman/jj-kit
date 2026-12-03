# @jjloneman/jj-kit-eslint-config

## 0.1.0

### Minor Changes

- ✨ **eslint-plugin:** Report and delete a blank line inside an import group that no comment follows, through the new `jj-kit/no-blank-line-in-import-group` rule, which reuses `perfectionist/sort-imports`' own grouping and takes its options. (04e3b5a)
- ✨ **eslint-config:** Publish the kit's ESLint config: `createConfig({ tsconfigRootDir })` returns a flat config with strict typed TypeScript and one import per module, sorted JSON and YAML keys, `package.json` in `name`, `version`, `description` order, GitHub's YAML alphabetized except identity and conditions pinned first and the long block last, with every `uses:` pinned, and the kit's own rules, with options for ignores, JSONC files, `package.json` head keys, GitHub YAML pins, boolean prefixes, `main`-last scripts, `.tsx`, Vitest and a default project, and `packageJsonOrder`, `githubYamlOrder` and `keyOrder` helpers for repos that wire the sort rules themselves. (a1495f4)
- ✨ **eslint-plugin:** Add `long-comment-block`, which reports a comment of three lines or more written as stacked `//` lines and fixes it to a starred block; the config turns it on with each `Given - `, `When - ` and `Then - ` line of a test its own comment. (9b9edca)
- ✨ **eslint-plugin:** Add `max-regex-length`, which reports a regex that runs past 80 columns, where Prettier can't wrap it, and splits a long alternation into one `String.raw` piece per line, keeping its source and flags; the plugin now depends on `@eslint-community/regexpp` at ESLint's own range, and the config turns the rule on through `recommended`. (2750613)
- ✨ **eslint-config:** Add a `sortImports` option to `createConfig` that sets `perfectionist/sort-imports` and `jj-kit/no-blank-line-in-import-group` to one object, merged over the kit's defaults, and point `no-blank-line-in-import-group`'s docs at it (bd211c1)
- ✨ **eslint-config:** Export `sortImportsRules(overrides)` and its `SortImportsRules` type, which set `perfectionist/sort-imports` and `jj-kit/no-blank-line-in-import-group` to one object merged over the kit's defaults, for a later config object that changes import options for some files, and point `no-blank-line-in-import-group`'s docs at it (3d38adf)
- ✨ **eslint-plugin:** Add `jj-kit/multi-key-item-spacing`, which wants a blank line around a YAML list item that's a mapping with more than one key and adds it with `--fix`, and `jj-kit/emoji-job-step-names`, which wants every GitHub Actions job's and named step's `name` to open with an emoji; both read YAML, so `recommended` leaves them out, and `jj-kit-eslint-config` turns the first on for every YAML file and the second on for GitHub's YAML. (7467962)

### Patch Changes

- 🔧 **eslint-config:** Let a comment sit between two imports of one group with the blank line above it that every comment takes: `perfectionist/sort-imports` sets `newlinesInside: "ignore"`, so it doesn't report that blank line as extra spacing, and `eslint --fix` doesn't loop between it and `@stylistic/lines-around-comment`; a repo that sets its own options on `sort-imports` repeats it. (240d27e)
- ✨ **eslint-plugin:** `max-regex-length` now reads a named regex piece, the value of a camelCase `*Pattern` key such as `pathPattern`, or a `const` in the same file whose name reaches a `RegExp` call or such a key, and reports one past the limit, without a fix, under a new `longPiece` message; the config builds `package.json`'s `exports` path pattern from named pieces. (8002e00)
- ✨ **eslint-config:** Register `@typescript-eslint`, `@stylistic`, `tsdoc`, `perfectionist` and `jj-kit` for every file, so a later config object can turn their rules on for a glob that also reaches a `.mjs` file, rather than ESLint stopping with "Could not find plugin"; a repo that registers its own copy of one of them for any file now gets "Cannot redefine plugin" there (546b7b1)
- Updated dependencies [a1495f4, 04e3b5a, f5b7918, 39f85da, 9b9edca, 2750613, 8002e00, e203749, ffa3a9d, bd211c1, 3d38adf, 7467962]
  - @jjloneman/jj-kit-eslint-plugin@0.1.0
