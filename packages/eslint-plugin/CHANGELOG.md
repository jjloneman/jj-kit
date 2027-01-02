# @jjloneman/jj-kit-eslint-plugin

## 0.7.0

### Minor Changes

- ✨ **eslint-config:** Add `jj-kit/prefer-object-param`, on in the plugin's `recommended` and so in the config for TypeScript, which reports a named function with two or more parameters, so it takes one object instead. It leaves alone a signature something else fixes: a callback, inline or passed by name as `rows.sort(byName)` does, a function with a written type, an overload and a type predicate; methods and constructors don't count. The config also turns on ESLint's `func-style`, so a named function is a `function` declaration rather than an arrow bound to a variable, unless that variable has a written type. Neither has a fix. (c087559)
- ✨ **eslint-config:** Add `jj-kit/no-first-only-replace`, on in the plugin's `recommended` and so in the config for TypeScript, which reports a `.replace` that changes only the first match of a string nearly always meant everywhere, such as `text.replace("\n", "\r\n")`. It reads the patterns CodeQL's `js/incomplete-sanitization` does, plus `"\r\n"`, and suggests `replaceAll` rather than fixing, since that changes what the code does. Where only the first match is meant, turn it off on that line and say why. (3aba415)
- ✨ **eslint-plugin:** Add `jj-kit/table-test-description`, which reports a `test.each` or `describe.each` title with no `$description`, a table of plain values named by `%s` included, and a row written in place with no `description`. The config's `vitest` option turns it on, along with `vitest/require-top-level-describe`, which reports a test or a hook outside any `describe`. Neither has a fix: name each row, and move each hook into the `describe` blocks that need it, or turn either rule off. `jj-kit/test-phase-comments` now also reads a test made by `test.scoped`. (709ffa4)

## 0.6.0

### Minor Changes

- ✨ **eslint-plugin:** Add `jj-kit/test-phase-comments`, which reports a test with no `// Given - …`, `// When - …` or `// Then - …` comment, and a phase with no hyphen and description; `eslint --fix` adds a blank line between two stacked ones. The config's `vitest` option turns it on. The config also keeps every stacked phase apart, where `eslint --fix` folded three comment lines into one block when the last two were each an `And`, a `Setup`, a `Cleanup`, a joined phase or one with no description. So a run of `//` lines in any TypeScript file is no longer made a block where lines that open with a label, such as `Setup:`, split it. The plugin exports the pattern as `PHASE_PATTERN`, for `long-comment-block`'s `partitionPattern`. (0c8ddf4)

## 0.5.0

### Minor Changes

- ✨ **eslint-plugin:** Extend `jj-kit/header-comment-spacing` past imports: it now also wants a blank line under a file's header comment above a first `export … from`, which `perfectionist/sort-exports` moves, or a first named function, class, type, interface or enum, which `perfectionist/sort-modules` moves, and it reports TypeScript's `//` file pragmas, such as `// @ts-check` and `/// <reference … />`, which stop working once moved below code. A doc comment above a first declaration or re-export stays attached to it, unless it holds a file-level tag such as `@packageDocumentation` or a JSX pragma. `jj-kit-eslint-config` also turns the rule on in its `sortModulesMainLast` JavaScript scripts. (416f925)
- ✨ **eslint-config:** Add `jj-kit/header-comment-spacing`, on in `recommended` and in the shared TypeScript config: it wants a blank line between a file's header block comment and its first import, which `perfectionist/sort-imports` would otherwise move the header with, and adds it with `--fix`. (e6dc692)
- ✨ **eslint-plugin:** Let `eslint --fix` wrap the simple comments `jj-kit/max-comment-length` reports in JavaScript and TypeScript: a one-line `/** … */` comment of plain prose, with or without one trailing `@example`, becomes a starred block, and a `//` comment with no other `//` line beside it goes onto a second line when two are enough. Every other comment past the limit, such as a line inside a multi-line block, is still reported to wrap by hand. (75394ea)

## 0.4.0

### Minor Changes

- ✨ **repo:** Support pins of the kit's own reusable workflows: `jj-kit/pinned-uses` passes `jjloneman/jj-kit/.github/workflows/<name>.yml@<sha> # <name>@<x.y.z>`, and `require-changeset` ships a file outside every package's folder with the package whose manifest lists it in `"jj-kit": { "ships": [...] }`. (166b412)

## 0.3.0

### Minor Changes

- ✨ **eslint:** Add `max-comment-length`, in `recommended`, which reports a comment that runs past column 80, since Prettier never wraps one; a line no wrap could bring within 80, such as one holding a long URL or code span, and a directive are left alone. (7a1ff4d)
- ✨ **eslint:** Let `max-comment-length` read YAML comments, under eslint-plugin-yml's `yml/yaml` language, and JSONC comments, under eslint-plugin-jsonc's `jsonc/x`, now an optional peer; a YAML tool's one-line directive, such as `# yaml-language-server:` or `# renovate:`, and a pin's trailing tag after a full commit SHA or `sha256` digest, such as `uses: <action>@<sha> # vX.Y.Z`, are left alone. (c13f999)

### Patch Changes

- 🔧 **eslint-plugin:** `pinned-uses` reports a `uses` key written as an alias, such as `*u : <pin>`, and a `uses:` inside a mapping key, such as `? uses: <pin>`, whatever the value, since Renovate never reads one, and the pin check misses a `uses:` in a key and reads an alias key only by its anchor's name, so an unpinned value there could pass. (1fdbb3b)
- 🔧 **eslint-plugin:** `emoji-job-step-names` now checks a job's or step's `name` written as an alias key, such as `*n : build`, and reads `jobs`, `steps` and `runs` keys written that way, as well as a number used as a job id. (e29ec08)
- 🔧 **eslint-plugin:** `pinned-uses` holds an image pinned by digest, `docker://<image>@sha256:<digest>`, to the form Renovate's github-actions manager reads, as it does a third-party pin: on the `uses:` key's own line, the value bare or quoted, with no YAML anchor, YAML tag or escape, and nothing after it but a ` #` comment, under `lockfile` too; any other form is reported with a new `managerImage` message, since its digest never updates. (8602640)
- 🔧 **eslint-plugin:** `pinned-uses` now reports a digest-pinned image Renovate reads but never moves on purpose, each with its own message: one with no tag, an empty tag or `latest` (`imageTag`), whose digest follows `latest` across major versions; one with a `$` (`imageVariable`), which Renovate skips; and one named `jjloneman/jj-kit` or under it (`imageKit`), which the kit's preset turns Renovate off for. Write `docker://<image>:<tag>@sha256:<digest>`; an image with an empty name is reported as unpinned. (3b1e4d2)
- 🔧 **eslint-plugin:** `pinned-uses` reports a third-party pin, or an exact tag under `lockfile`, written in a form Renovate's github-actions manager can't read, such as a tagged or anchored value, a quoted key, a value on the next line, a flow mapping or a tab before the tag's `#`, since such a pin never updates. (9a1ae2e)
- ✨ **readme-badges:** The README's badge row is now written by `jj-kit-readme-badges`, between two marker comments, from a `jj-kit.badges` key in `package.json`; on `jj-kit-git-hooks` the pnpm badge shows only `MAJOR.MINOR.PATCH`, as the root README's does. (6fc1323)

## 0.2.0

### Minor Changes

- 🔧 **eslint-config:** `jj-kit/lines-around-comment` wraps `@stylistic/lines-around-comment` and lets a comment open a value or a list, such as a doc comment above a union's first member right after `=`, or a comment after `(`, `{`, `<` or an operator, where Prettier deletes the blank line; `jj-kit-eslint-config` turns it on in place of stylistic's, on the same options, so an `eslint-disable` comment or a later override naming `@stylistic/lines-around-comment` now names `jj-kit/lines-around-comment` instead. (9697eaf)

### Patch Changes

- 🔧 **eslint-plugin:** `long-comment-block` counts a `@ts-expect-error` or `@ts-ignore` as reaching a run exactly when TypeScript's walk back from an error does, past blank lines and lines that open with `//`, so it fixes a run past a block comment and no longer folds one past a code line that opens with `//`, which turned the suppression off. (9011890)
- 🔧 **eslint-plugin:** `long-comment-block` ends a `//` run at a JSX pragma, such as `@jsxImportSource`, which TypeScript, Deno and swc read only in a block, so its fix no longer turns one on, and leaves a multi-line block that holds one out of the bare report. (f0a4d00)
- 🔧 **eslint-plugin:** `jj-kit/pinned-uses` passes a kit action's SHA pin with the action's own `# <name>@<x.y.z>` tag, the form the kit's Renovate preset reads, and names that form when a kit pin is wrong (33122f1)
- 🔧 **eslint-plugin:** `jj-kit/pinned-uses` reports every pin of a path in jj-kit's repo that the kit's Renovate preset can't update: a kit pin with `# vX.Y.Z`, a kit exact tag under `lockfile`, a path in another case or outside `jjloneman/jj-kit/actions/<name>`, and a kit pin with an anchor, tag or escape on its value, on the line after `uses:`, or behind a quoted key. (b569b63)
- 📝 **repo:** The README opens with a row of shields.io badges, sorted by label: CI, coverage, downloads, GitHub, last updated, license, node, npm, OKF, each required peer, provenance and unpacked size, plus types where the package ships them and pnpm on `jj-kit-git-hooks`. (14a6310)

## 0.1.0

### Minor Changes

- ✨ **eslint-config:** Add `jj-kit/pinned-uses`, which reports a GitHub Actions `uses:` that's neither a local path, a digest-pinned image nor a full commit SHA with its `# vX.Y.Z` tag; it reads YAML, so `recommended` leaves it out, and `recommended` now turns on only the rules whose `meta.docs.recommended` is `true`. (a1495f4)
- ✨ **eslint-plugin:** Report and delete a blank line inside an import group that no comment follows, through the new `jj-kit/no-blank-line-in-import-group` rule, which reuses `perfectionist/sort-imports`' own grouping and takes its options. (04e3b5a)
- ✨ **eslint-plugin:** Publish the kit's ESLint plugin with one rule, `jj-kit/no-dotted-jsdoc-param`, which reports a TSDoc `@param options.key` that no editor tooltip reads, and a `recommended` config that turns it on. (f5b7918)
- ✨ **eslint-plugin:** Add `long-comment-block`, which reports a comment of three lines or more written as stacked `//` lines and fixes it to a starred block; the config turns it on with each `Given - `, `When - ` and `Then - ` line of a test its own comment. (9b9edca)
- ✨ **eslint-plugin:** Add `max-regex-length`, which reports a regex that runs past 80 columns, where Prettier can't wrap it, and splits a long alternation into one `String.raw` piece per line, keeping its source and flags; the plugin now depends on `@eslint-community/regexpp` at ESLint's own range, and the config turns the rule on through `recommended`. (2750613)
- ✨ **eslint-plugin:** `max-regex-length` now reads a named regex piece, the value of a camelCase `*Pattern` key such as `pathPattern`, or a `const` in the same file whose name reaches a `RegExp` call or such a key, and reports one past the limit, without a fix, under a new `longPiece` message; the config builds `package.json`'s `exports` path pattern from named pieces. (8002e00)
- ☁️ **repo:** `jj-kit/pinned-uses` now accepts a `$/<path>` local action, and takes a `lockfile` option that passes an exact `vX.Y.Z` tag, or a prefixed one such as `verify/v0.5.1`, in workflows a workflow lockfile pins, but not a reusable workflow's. (3f34b9a)
- ✨ **eslint-plugin:** Add `jj-kit/multi-key-item-spacing`, which wants a blank line around a YAML list item that's a mapping with more than one key and adds it with `--fix`, and `jj-kit/emoji-job-step-names`, which wants every GitHub Actions job's and named step's `name` to open with an emoji; both read YAML, so `recommended` leaves them out, and `jj-kit-eslint-config` turns the first on for every YAML file and the second on for GitHub's YAML. (7467962)

### Patch Changes

- 🔧 **eslint-plugin:** Read block comments' directives in `long-comment-block` as their tools do: a `@ts-expect-error` or `@ts-ignore` on a multi-line block's last line now leaves the run under it unfixed, even with code after it on its line, and the block unreported, while one that only opens a multi-line block no longer leaves the run under it unfixed, and a multi-line block that opens with oxlint's, Biome's, Deno's or TSLint's directive or `#region` is no longer reported as bare. (c2a9392)
- 🔧 **eslint-plugin:** End a `long-comment-block` run at Deno's `@ts-types=`, `@ts-self-types=` and `@deno-types=` pragmas, in any case, so `--fix` no longer folds one into a starred block, where Deno doesn't read it, and stop reporting a multi-line block that opens with one as bare. (7098e03)
- 🔧 **eslint-plugin:** Read TypeScript's `//` directives in `long-comment-block` as TypeScript does: a `@ts-expect-error` or `@ts-ignore` whose name runs on, such as `@ts-ignore-next`, and `@ts-nocheck` or `@ts-check` in any case now end a run, so `--fix` no longer folds them into a block, while `//* @ts-ignore` no longer leaves the run under it unfixed. (39f85da)
- 🔧 **eslint-plugin:** `max-regex-length` now measures a regex where Prettier leaves it in formatted code, checked by a corpus test that runs the rule and Prettier over the same regexes, so it reports regexes it missed, such as one in a template's `${}` or a ternary's branch, and, in unformatted code, no longer reports or splits one Prettier would fit, such as after a hanging indent or a four-space indent. (05358a2)
- 🧪 **ci:** `jj-kit/pinned-uses` now reports an empty `uses:`, a bare anchor or tag included, and a pin whose owner, repo or path segment is `.` or `..`. (e203749)
- 📝 **eslint-plugin:** Give each rule its own docs page, `docs/rules/<rule>.md`, which ships in the package and which each rule's `meta.docs.url` now names instead of a README anchor. (ffa3a9d)
- ✨ **eslint-config:** Add a `sortImports` option to `createConfig` that sets `perfectionist/sort-imports` and `jj-kit/no-blank-line-in-import-group` to one object, merged over the kit's defaults, and point `no-blank-line-in-import-group`'s docs at it (bd211c1)
- ✨ **eslint-config:** Export `sortImportsRules(overrides)` and its `SortImportsRules` type, which set `perfectionist/sort-imports` and `jj-kit/no-blank-line-in-import-group` to one object merged over the kit's defaults, for a later config object that changes import options for some files, and point `no-blank-line-in-import-group`'s docs at it (3d38adf)
