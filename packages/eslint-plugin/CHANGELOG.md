# @jjloneman/jj-kit-eslint-plugin

## 0.1.0

### Minor Changes

- ✨ **eslint-config:** Add `jj-kit/pinned-uses`, which reports a GitHub Actions `uses:` that's neither a local path, a digest-pinned image nor a full commit SHA with its `# vX.Y.Z` tag; it reads YAML, so `recommended` leaves it out, and `recommended` now turns on only the rules whose `meta.docs.recommended` is `true`. (a1495f4)
- ✨ **eslint-plugin:** Report and delete a blank line inside an import group that no comment follows, through the new `jj-kit/no-blank-line-in-import-group` rule, which reuses `perfectionist/sort-imports`' own grouping and takes its options. (04e3b5a)
- ✨ **eslint-plugin:** Publish the kit's ESLint plugin with one rule, `jj-kit/no-dotted-jsdoc-param`, which reports a TSDoc `@param options.key` that no editor tooltip reads, and a `recommended` config that turns it on. (f5b7918)
- ✨ **eslint-plugin:** Add `long-comment-block`, which reports a comment of three lines or more written as stacked `//` lines and fixes it to a starred block; the config turns it on with each `Given - `, `When - ` and `Then - ` line of a test its own comment. (9b9edca)
- ✨ **eslint-plugin:** Add `max-regex-length`, which reports a regex that runs past 80 columns, where Prettier can't wrap it, and splits a long alternation into one `String.raw` piece per line, keeping its source and flags; the plugin now depends on `@eslint-community/regexpp` at ESLint's own range, and the config turns the rule on through `recommended`. (2750613)
- ✨ **eslint-plugin:** `max-regex-length` now reads a named regex piece, the value of a camelCase `*Pattern` key such as `pathPattern`, or a `const` in the same file whose name reaches a `RegExp` call or such a key, and reports one past the limit, without a fix, under a new `longPiece` message; the config builds `package.json`'s `exports` path pattern from named pieces. (8002e00)
- ✨ **eslint-plugin:** Add `jj-kit/multi-key-item-spacing`, which wants a blank line around a YAML list item that's a mapping with more than one key and adds it with `--fix`, and `jj-kit/emoji-job-step-names`, which wants every GitHub Actions job's and named step's `name` to open with an emoji; both read YAML, so `recommended` leaves them out, and `jj-kit-eslint-config` turns the first on for every YAML file and the second on for GitHub's YAML. (7467962)

### Patch Changes

- 🔧 **eslint-plugin:** Read TypeScript's `//` directives in `long-comment-block` as TypeScript does: a `@ts-expect-error` or `@ts-ignore` whose name runs on, such as `@ts-ignore-next`, and `@ts-nocheck` or `@ts-check` in any case now end a run, so `--fix` no longer folds them into a block, while `//* @ts-ignore` no longer leaves the run under it unfixed. (39f85da)
- 🧪 **ci:** `jj-kit/pinned-uses` now reports an empty `uses:`, a bare anchor or tag included, and a pin whose owner, repo or path segment is `.` or `..`. (e203749)
- 📝 **eslint-plugin:** Give each rule its own docs page, `docs/rules/<rule>.md`, which ships in the package and which each rule's `meta.docs.url` now names instead of a README anchor. (ffa3a9d)
- ✨ **eslint-config:** Add a `sortImports` option to `createConfig` that sets `perfectionist/sort-imports` and `jj-kit/no-blank-line-in-import-group` to one object, merged over the kit's defaults, and point `no-blank-line-in-import-group`'s docs at it (bd211c1)
- ✨ **eslint-config:** Export `sortImportsRules(overrides)` and its `SortImportsRules` type, which set `perfectionist/sort-imports` and `jj-kit/no-blank-line-in-import-group` to one object merged over the kit's defaults, for a later config object that changes import options for some files, and point `no-blank-line-in-import-group`'s docs at it (3d38adf)
