# @jjloneman/jj-kit-eslint-config

## 0.7.0

### Minor Changes

- ✨ **eslint-config:** Add `jj-kit/prefer-object-param`, on in the plugin's `recommended` and so in the config for TypeScript, which reports a named function with two or more parameters, so it takes one object instead. It leaves alone a signature something else fixes: a callback, inline or passed by name as `rows.sort(byName)` does, a function with a written type, an overload and a type predicate; methods and constructors don't count. The config also turns on ESLint's `func-style`, so a named function is a `function` declaration rather than an arrow bound to a variable, unless that variable has a written type. Neither has a fix. (c087559)
- ✨ **eslint-config:** Add `jj-kit/no-first-only-replace`, on in the plugin's `recommended` and so in the config for TypeScript, which reports a `.replace` that changes only the first match of a string nearly always meant everywhere, such as `text.replace("\n", "\r\n")`. It reads the patterns CodeQL's `js/incomplete-sanitization` does, plus `"\r\n"`, and suggests `replaceAll` rather than fixing, since that changes what the code does. Where only the first match is meant, turn it off on that line and say why. (3aba415)
- ✨ **eslint-plugin:** Add `jj-kit/table-test-description`, which reports a `test.each` or `describe.each` title with no `$description`, a table of plain values named by `%s` included, and a row written in place with no `description`. The config's `vitest` option turns it on, along with `vitest/require-top-level-describe`, which reports a test or a hook outside any `describe`. Neither has a fix: name each row, and move each hook into the `describe` blocks that need it, or turn either rule off. `jj-kit/test-phase-comments` now also reads a test made by `test.scoped`. (709ffa4)

### Patch Changes

- Updated dependencies [c087559, 3aba415, 709ffa4]
  - @jjloneman/jj-kit-eslint-plugin@0.7.0

## 0.6.0

### Minor Changes

- ✨ **eslint-plugin:** Add `jj-kit/test-phase-comments`, which reports a test with no `// Given - …`, `// When - …` or `// Then - …` comment, and a phase with no hyphen and description; `eslint --fix` adds a blank line between two stacked ones. The config's `vitest` option turns it on. The config also keeps every stacked phase apart, where `eslint --fix` folded three comment lines into one block when the last two were each an `And`, a `Setup`, a `Cleanup`, a joined phase or one with no description. So a run of `//` lines in any TypeScript file is no longer made a block where lines that open with a label, such as `Setup:`, split it. The plugin exports the pattern as `PHASE_PATTERN`, for `long-comment-block`'s `partitionPattern`. (0c8ddf4)
- ✨ **eslint-config:** Ask for a blank line above and below each `do`, `for`, `if`, `switch`, `try` and `while` statement and each `const`, `let`, `using` or `export default` value that wraps, exported or not, and above each `return`, through `@stylistic/padding-line-between-statements`, which padded only a call that wraps before. One-line declarations stay grouped. `eslint --fix`, then Prettier, adds the missing lines; run both twice, since a statement Prettier wraps is padded only by the next `eslint --fix`. (c491cc3)

### Patch Changes

- ⬆️ **deps:** Update `@arethetypeswrong/cli`, `@changesets/cli`, `@changesets/config`, `@changesets/types`, `@eslint-community/regexpp`, `@stylistic/eslint-plugin`, `@types/node`, `@typescript-eslint/utils`, `@vitest/coverage-v8`, `eslint`, `eslint-plugin-yml`, `pnpm`, `prettier`, `tsdown`, `typescript-eslint` and `vitest`. (547813f)
- Updated dependencies [0c8ddf4]
  - @jjloneman/jj-kit-eslint-plugin@0.6.0

## 0.5.0

### Minor Changes

- ✨ **repo:** Lint the root's `okf.config.json` as JSON with comments, since okf-tools reads comments in it, so a repo no longer names it in `jsoncFiles`. (fb4c934)

## 0.4.1

### Patch Changes

- ✨ **doctor:** Name `typescript@6.0.x` in the README's install command, since a plain `typescript` installs TypeScript 7, which the config doesn't support yet. (efc2b6e)

## 0.4.0

### Minor Changes

- ✨ **eslint-plugin:** Extend `jj-kit/header-comment-spacing` past imports: it now also wants a blank line under a file's header comment above a first `export … from`, which `perfectionist/sort-exports` moves, or a first named function, class, type, interface or enum, which `perfectionist/sort-modules` moves, and it reports TypeScript's `//` file pragmas, such as `// @ts-check` and `/// <reference … />`, which stop working once moved below code. A doc comment above a first declaration or re-export stays attached to it, unless it holds a file-level tag such as `@packageDocumentation` or a JSX pragma. `jj-kit-eslint-config` also turns the rule on in its `sortModulesMainLast` JavaScript scripts. (416f925)
- ✨ **eslint-config:** Add `jj-kit/header-comment-spacing`, on in `recommended` and in the shared TypeScript config: it wants a blank line between a file's header block comment and its first import, which `perfectionist/sort-imports` would otherwise move the header with, and adds it with `--fix`. (e6dc692)
- ✨ **eslint-plugin:** Let `eslint --fix` wrap the simple comments `jj-kit/max-comment-length` reports in JavaScript and TypeScript: a one-line `/** … */` comment of plain prose, with or without one trailing `@example`, becomes a starred block, and a `//` comment with no other `//` line beside it goes onto a second line when two are enough. Every other comment past the limit, such as a line inside a multi-line block, is still reported to wrap by hand. (75394ea)

### Patch Changes

- Updated dependencies [416f925, e6dc692, 75394ea]
  - @jjloneman/jj-kit-eslint-plugin@0.5.0

## 0.3.1

### Patch Changes

- ✨ **repo:** Support pins of the kit's own reusable workflows: `jj-kit/pinned-uses` passes `jjloneman/jj-kit/.github/workflows/<name>.yml@<sha> # <name>@<x.y.z>`, and `require-changeset` ships a file outside every package's folder with the package whose manifest lists it in `"jj-kit": { "ships": [...] }`. (166b412)
- Updated dependencies [166b412]
  - @jjloneman/jj-kit-eslint-plugin@0.4.0

## 0.3.0

### Minor Changes

- ✨ **eslint-config:** Lint `.json5` files, which ESLint skipped before, with eslint-plugin-jsonc's JSON5 preset and keys alphabetized at every level, and pnpm's `package.json5` in `package.json`'s order; a `.json5` file with unsorted keys, an empty one, or one a repo's own config object reaches with the kit's JavaScript rules, such as `sortImportsRules()` for `scripts/*`, now fails lint; `eslint --fix` sorts the keys. (3990726)
- ✨ **eslint:** Add `max-comment-length`, in `recommended`, which reports a comment that runs past column 80, since Prettier never wraps one; a line no wrap could bring within 80, such as one holding a long URL or code span, and a directive are left alone. (7a1ff4d)
- ✨ **eslint:** Turn `jj-kit/max-comment-length` on for every YAML, JSON, JSONC and JSON5 file, so a comment there past column 80 fails lint, unless no wrap could fit it, it's a tool's directive, or it's a pin's trailing tag; a repo with long YAML or JSONC comments must wrap them. (c13f999)

### Patch Changes

- 🔧 **eslint-plugin:** `pinned-uses` reports a `uses` key written as an alias, such as `*u : <pin>`, and a `uses:` inside a mapping key, such as `? uses: <pin>`, whatever the value, since Renovate never reads one, and the pin check misses a `uses:` in a key and reads an alias key only by its anchor's name, so an unpinned value there could pass. (1fdbb3b)
- 🔧 **eslint-plugin:** `emoji-job-step-names` now checks a job's or step's `name` written as an alias key, such as `*n : build`, and reads `jobs`, `steps` and `runs` keys written that way, as well as a number used as a job id. (e29ec08)
- 🔧 **eslint-plugin:** `pinned-uses` holds an image pinned by digest, `docker://<image>@sha256:<digest>`, to the form Renovate's github-actions manager reads, as it does a third-party pin: on the `uses:` key's own line, the value bare or quoted, with no YAML anchor, YAML tag or escape, and nothing after it but a ` #` comment, under `lockfile` too; any other form is reported with a new `managerImage` message, since its digest never updates. (8602640)
- 🔧 **eslint-plugin:** `pinned-uses` now reports a digest-pinned image Renovate reads but never moves on purpose, each with its own message: one with no tag, an empty tag or `latest` (`imageTag`), whose digest follows `latest` across major versions; one with a `$` (`imageVariable`), which Renovate skips; and one named `jjloneman/jj-kit` or under it (`imageKit`), which the kit's preset turns Renovate off for. Write `docker://<image>:<tag>@sha256:<digest>`; an image with an empty name is reported as unpinned. (3b1e4d2)
- 🔧 **eslint-plugin:** `pinned-uses` reports a third-party pin, or an exact tag under `lockfile`, written in a form Renovate's github-actions manager can't read, such as a tagged or anchored value, a quoted key, a value on the next line, a flow mapping or a tab before the tag's `#`, since such a pin never updates. (9a1ae2e)
- ✨ **readme-badges:** The README's badge row is now written by `jj-kit-readme-badges`, between two marker comments, from a `jj-kit.badges` key in `package.json`; on `jj-kit-git-hooks` the pnpm badge shows only `MAJOR.MINOR.PATCH`, as the root README's does. (6fc1323)
- Updated dependencies [1fdbb3b, e29ec08, 8602640, 3b1e4d2, 9a1ae2e, 7a1ff4d, 6fc1323, c13f999]
  - @jjloneman/jj-kit-eslint-plugin@0.3.0

## 0.2.0

### Minor Changes

- 🔧 **eslint-config:** `jj-kit/lines-around-comment` wraps `@stylistic/lines-around-comment` and lets a comment open a value or a list, such as a doc comment above a union's first member right after `=`, or a comment after `(`, `{`, `<` or an operator, where Prettier deletes the blank line; `jj-kit-eslint-config` turns it on in place of stylistic's, on the same options, so an `eslint-disable` comment or a later override naming `@stylistic/lines-around-comment` now names `jj-kit/lines-around-comment` instead. (9697eaf)

### Patch Changes

- 📝 **repo:** The README's `jj-kit/pinned-uses` bullet names the kit action pin form too: a full SHA passes with its `# vX.Y.Z` tag or, for a kit action, its own `# <name>@<x.y.z>` tag. (22a451b)
- 📝 **repo:** The README opens with a row of shields.io badges, sorted by label: CI, coverage, downloads, GitHub, last updated, license, node, npm, OKF, each required peer, provenance and unpacked size, plus types where the package ships them and pnpm on `jj-kit-git-hooks`. (14a6310)
- Updated dependencies [9697eaf, 9011890, f0a4d00, 33122f1, b569b63, 14a6310]
  - @jjloneman/jj-kit-eslint-plugin@0.2.0

## 0.1.0

### Minor Changes

- ✨ **eslint-plugin:** Report and delete a blank line inside an import group that no comment follows, through the new `jj-kit/no-blank-line-in-import-group` rule, which reuses `perfectionist/sort-imports`' own grouping and takes its options. (04e3b5a)
- ✨ **eslint-config:** Publish the kit's ESLint config: `createConfig({ tsconfigRootDir })` returns a flat config with strict typed TypeScript and one import per module, sorted JSON and YAML keys, `package.json` in `name`, `version`, `description` order, GitHub's YAML alphabetized except identity and conditions pinned first and the long block last, with every `uses:` pinned, and the kit's own rules, with options for ignores, JSONC files, `package.json` head keys, GitHub YAML pins, boolean prefixes, `main`-last scripts, `.tsx`, Vitest and a default project, and `packageJsonOrder`, `githubYamlOrder` and `keyOrder` helpers for repos that wire the sort rules themselves. (a1495f4)
- ✨ **eslint-plugin:** Add `long-comment-block`, which reports a comment of three lines or more written as stacked `//` lines and fixes it to a starred block; the config turns it on with each `Given - `, `When - ` and `Then - ` line of a test its own comment. (9b9edca)
- ✨ **eslint-config:** Sort `main` last in `.js`, `.mjs` and `.cjs` scripts under a `sortModulesMainLast` glob too, which turns `perfectionist/sort-modules` on there, so their other functions and classes sort as well; `.json`, `.yaml` and `.jsx` files under the glob stay out (c6366f5)
- ✨ **eslint-plugin:** Add `max-regex-length`, which reports a regex that runs past 80 columns, where Prettier can't wrap it, and splits a long alternation into one `String.raw` piece per line, keeping its source and flags; the plugin now depends on `@eslint-community/regexpp` at ESLint's own range, and the config turns the rule on through `recommended`. (2750613)
- ✨ **eslint-config:** Add a `sortImports` option to `createConfig` that sets `perfectionist/sort-imports` and `jj-kit/no-blank-line-in-import-group` to one object, merged over the kit's defaults, and point `no-blank-line-in-import-group`'s docs at it (bd211c1)
- ✨ **eslint-config:** Add a `sortImportsOverrides` option to `createConfig` that sets `perfectionist/sort-imports` and `jj-kit/no-blank-line-in-import-group` for some TypeScript files, merging each entry's options over the repo's `sortImports` and narrowing its globs to the kit's TypeScript files, and export its `SortImportsOverride` type (fbfdc89)
- ✨ **eslint-config:** Export `sortImportsRules(overrides)` and its `SortImportsRules` type, which set `perfectionist/sort-imports` and `jj-kit/no-blank-line-in-import-group` to one object merged over the kit's defaults, for a later config object that changes import options for some files, and point `no-blank-line-in-import-group`'s docs at it (3d38adf)
- ✨ **eslint-plugin:** Add `jj-kit/multi-key-item-spacing`, which wants a blank line around a YAML list item that's a mapping with more than one key and adds it with `--fix`, and `jj-kit/emoji-job-step-names`, which wants every GitHub Actions job's and named step's `name` to open with an emoji; both read YAML, so `recommended` leaves them out, and `jj-kit-eslint-config` turns the first on for every YAML file and the second on for GitHub's YAML. (7467962)

### Patch Changes

- 🔧 **eslint-config:** Let a comment sit between two imports of one group with the blank line above it that every comment takes: `perfectionist/sort-imports` sets `newlinesInside: "ignore"`, so it doesn't report that blank line as extra spacing, and `eslint --fix` doesn't loop between it and `@stylistic/lines-around-comment`; a repo that sets its own options on `sort-imports` repeats it. (240d27e)
- ✨ **eslint-plugin:** `max-regex-length` now reads a named regex piece, the value of a camelCase `*Pattern` key such as `pathPattern`, or a `const` in the same file whose name reaches a `RegExp` call or such a key, and reports one past the limit, without a fix, under a new `longPiece` message; the config builds `package.json`'s `exports` path pattern from named pieces. (8002e00)
- ✨ **eslint-config:** Register `@typescript-eslint`, `@stylistic`, `tsdoc`, `perfectionist` and `jj-kit` for every file, so a later config object can turn their rules on for a glob that also reaches a `.mjs` file, rather than ESLint stopping with "Could not find plugin"; a repo that registers its own copy of one of them for any file now gets "Cannot redefine plugin" there (546b7b1)
- Updated dependencies [a1495f4, 04e3b5a, f5b7918, c2a9392, 7098e03, 39f85da, 9b9edca, 05358a2, 2750613, 8002e00, e203749, 3f34b9a, ffa3a9d, bd211c1, 3d38adf, 7467962]
  - @jjloneman/jj-kit-eslint-plugin@0.1.0
