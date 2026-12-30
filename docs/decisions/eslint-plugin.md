---
type: Decision
title: "How the ESLint plugin is shaped"
description:
  "`jj-kit-eslint-plugin` registers its rules under the `jj-kit` namespace, set
  as `meta.namespace` too, exports the plugin as its default and each rule by
  name, turns on in `recommended` only the rules whose `meta.docs.recommended`
  is `true`, and is loaded from source through its workspace `exports`;
  `pinned-uses`, which reads YAML, joined it from `eslint-rules/`, and
  `no-blank-line-in-import-group` reuses perfectionist's own `sort-imports`
  grouping; `lines-around-comment` runs stylistic's own rule, minus its report
  on a comment that opens a value or a list; `long-comment-block`, in
  `recommended`, reports a stacked `//` comment of three lines or more, fixing
  it into a starred block where it's safe, and a multi-line block that isn't
  starred; `header-comment-spacing`, in `recommended`, reports a header block
  comment or `//` pragma that `sort-imports`, `sort-exports` or `sort-modules`
  would move with the file's first statement, fixing it ahead of the sorter; the
  plugin's YAML rules, `pinned-uses`, `multi-key-item-spacing` and
  `emoji-job-step-names`, `lines-around-comment`,
  `no-blank-line-in-import-group`, `table-test-description` and
  `test-phase-comments` stay out of `recommended`; `table-test-description`
  reports a table test not named by its rows' `description`;
  `test-phase-comments` reports a test that marks none of its phases, a
  malformed phase and two stacked ones; each rule's docs are their own
  `docs/rules/<rule>.md`, which its `meta.docs.url` names; `max-regex-length`
  parses with `@eslint-community/regexpp`, its one runtime dependency, at
  ESLint's own range; `max-comment-length`, in `recommended`, reports a comment
  past column 80, line by line, in JavaScript, YAML and JSONC, unless no wrap
  could bring its line there, it's a directive, or it's a YAML pin's tag, and
  fixes only a one-line JavaScript comment that wraps without judgment;
  `no-first-only-replace`, in `recommended`, reports a `.replace` that changes
  only the first match of the string patterns CodeQL's
  `js/incomplete-sanitization` reports, and suggests `replaceAll`;
  `prefer-object-param`, in `recommended`, reports a named function with two or
  more parameters, unless something else fixes its signature."
tags:
  - comments
  - eslint
  - github-actions
  - imports
  - jj-kit-eslint-plugin
  - peer-dependencies
  - pinning
  - regex
  - typescript
  - yaml
sources:
  - id: biome-suppressions
    resource: https://biomejs.dev/analyzer/suppressions/#write-a-suppression-comment
    title: "Biome docs, Suppressions: Write a suppression comment"
  - id: codeql-incomplete-sanitization
    resource: https://github.com/github/codeql/blob/main/javascript/ql/src/Security/CWE-116/IncompleteSanitization.ql
    title: "CodeQL source, IncompleteSanitization.ql"
  - id: deno-graph-jsx-pragmas
    resource: https://github.com/denoland/deno_graph/blob/c8786dc541753ffd12222890d3be24c4113a0102/src/ast/mod.rs
    title: deno_graph 0.111.1 source, ast/mod.rs
  - id: deno-graph-type-pragmas
    resource: https://github.com/denoland/deno_graph/blob/c8786dc541753ffd12222890d3be24c4113a0102/src/analysis.rs
    title: deno_graph 0.111.1 source, analysis.rs
  - id: deno-lint-ignore-directives
    resource: https://github.com/denoland/deno_lint/blob/main/src/ignore_directives.rs
    title: deno_lint source, ignore_directives.rs
  - id: eslint-configure-plugins
    resource: https://eslint.org/docs/latest/use/configure/plugins#use-plugin-rules
    title: "ESLint docs, Configure Plugins: Use Plugin Rules"
  - id: eslint-plugin-configs
    resource: https://eslint.org/docs/latest/extend/plugins#configs-in-plugins
    title: "ESLint docs, Create Plugins: Configs in Plugins"
  - id: eslint-plugin-meta
    resource: https://eslint.org/docs/latest/extend/plugins#meta-data-in-plugins
    title: "ESLint docs, Create Plugins: Meta Data in Plugins"
  - id: oxlint-ignore-comments
    resource: https://oxc.rs/docs/guide/usage/linter/ignore-comments.html#inline-ignore-comments
    title: "oxc docs, Ignore comments: Inline ignore comments"
  - id: swc-jsx-directives
    resource: https://github.com/swc-project/swc/blob/main/crates/swc_ecma_transforms_react/src/jsx/mod.rs
    title: swc source, swc_ecma_transforms_react's jsx/mod.rs
  - id: tslint-rule-flags
    resource: https://palantir.github.io/tslint/usage/rule-flags/
    title: "TSLint docs, Rule Flags"
  - id: unicode-emoji
    resource: https://www.unicode.org/reports/tr51/
    title: "Unicode Technical Standard #51, Unicode Emoji"
  - id: yaml-chomping
    resource: https://yaml.org/spec/1.2.2/#8112-block-chomping-indicator
    title: YAML 1.2.2, Block Chomping Indicator
status: stable
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-30T19:46:46Z" }
verified:
  - { by: "human:jjloneman", at: "2026-12-15T04:07:04Z" }
  - { by: "human:jjloneman", at: "2026-12-25T09:28:55Z" }
  - { by: "human:jjloneman", at: "2026-12-28T01:36:33Z" }
  - { by: "human:jjloneman", at: "2026-12-28T14:47:32Z" }
  - { by: "human:jjloneman", at: "2026-12-30T20:24:24Z" }
---

# How the ESLint plugin is shaped

- The owner's repos each carried a copy of the same `no-dotted-jsdoc-param`
  rule, registered as `local/`, in diverging versions.
- Publishing it needs a rule ID prefix, an export shape, and a way for jj-kit to
  lint itself with the code under review.

## Decision

- **As of 2026-11-28,** from `packages/eslint-plugin/`, as [#9] built it.
- **The namespace is `jj-kit`**, so a rule's ID is `jj-kit/<rule>`, such as
  `jj-kit/no-dotted-jsdoc-param`.
  - `recommended` registers the plugin under `jj-kit` and turns every rule on as
    an error, its list built from `rules` so a new rule is on the day it's
    added, unless the rule's `meta.docs.recommended` is `false`.
    - Every rule sets `meta.docs.recommended` outright, through the plugin's
      `KitRule` type, so `recommended` reads it with no fallback.
    - Each YAML rule sets it `false`, `pinned-uses` since [#10] and
      `multi-key-item-spacing` and `emoji-job-step-names` since [#44]: a repo
      extends `recommended` beside its JavaScript and TypeScript `files`, where
      a YAML rule would stop ESLint with a config error.
      - **Rejected: a `yaml` or `github-yaml` config in the plugin** for them
        ([#44]), since every consumer gets them through `jj-kit-eslint-config`,
        which owns the file globs; one here would repeat those globs, and can
        come later if a repo uses the plugin alone.
  - `recommended` sets no `files`, as ESLint's own plugin
    docs[^eslint-plugin-configs] and typescript-eslint's rules config don't; a
    repo scopes it with `extends` beside its own `files`.
    - **Rejected: `files` set to the JavaScript and TypeScript extensions,**
      since `extends` intersects it with the repo's own `files`, so a repo that
      extends it for `.vue` or `.svelte` files would lint nothing, with no
      warning, and the `jj-kit` key wouldn't be registered there either (the
      owner chose on 2026-11-28).
    - **Rejected: `recommended` as an array,** with the plugin registered in an
      entry that has no `files` and the rules in one that has; it registers the
      key everywhere, but the rules entry still intersects with the repo's
      `files`, and the type change ripples into every example.
    - `no-dotted-jsdoc-param`'s, `long-comment-block`'s and
      `no-blank-line-in-import-group`'s `meta.languages` is `js/js`, so a repo
      that turns one on for a file a language plugin parses, such as Markdown,
      whose source has no JavaScript comments, gets a config error from ESLint
      naming the rule, rather than the rule crashing (read in ESLint 10.15.0's
      `lib/config/config.js`).
  - `meta.namespace` is `jj-kit` too, so `defineConfig` renames `recommended`'s
    rules when a repo registers the plugin under its own key and extends
    `<key>/recommended`[^eslint-plugin-meta]; `src/index.test.ts` checks it.
    - It renames only the rules: `recommended` still registers the plugin as
      `jj-kit`, so a repo that already has another plugin under that key gets
      `Cannot redefine plugin "jj-kit"`, which a test also pins.
  - **Rejected: `kit`,** shorter, and matching what was then the package prefix,
    `kit-`; the owner chose `jj-kit` on 2026-11-28, since "kit" could mean
    anything, and [#45] renamed the packages to match.
    - The prefix isn't only in configs and disable comments: ESLint prints the
      rule ID beside every violation, in the CLI, in the editor and as `ruleId`
      in JSON output.
  - **Rejected: `jjloneman`,** the npm scope, which also holds the owner's
    packages outside the kit; flat config takes any key the `plugins` object
    uses[^eslint-configure-plugins].
  - **Rejected: `local`,** the prefix before [#9], since it means a rule defined
    in the repo itself, which `pinned-uses` was until [#10] moved it in.
  - **Rejected: no `meta.namespace`,** which leaves a repo that registers the
    plugin under another key with rule names that don't match it.
- **The default export is the plugin; each rule is a named export too**, such as
  `NO_DOTTED_JSDOC_PARAM`.
  - **Rejected: a default export only,** which would make a repo reach into
    `plugin.rules` to register one rule under its own namespace.
- **`eslint` `^10.2.0` is a peer dependency, and the package's one runtime
  dependency is `@eslint-community/regexpp`**, the regex parser
  `max-regex-length` needs (see below).
  - It takes ESLint's own range, `^4.12.2` in eslint 10.15.0's `package.json`,
    so a consumer installs the copy ESLint already brings, as AGENTS.md's
    exact-pinning exception allows for a peer's dependency ([#71]).
    - **Rejected: an exact pin,** which installs a second copy whenever ESLint's
      resolves to another patch.
  - eslint-plugin-perfectionist `^5.14.0` is an optional peer, for
    `no-blank-line-in-import-group` alone (see below), as eslint-plugin-yml is
    for the YAML rules, which run on the `yml/yaml` language it provides.
  - eslint-plugin-jsonc `^3.4.2` is an optional peer too, for
    `max-comment-length` on its `jsonc/x` language alone ([#186]), at the
    version the rule's tests run on, the floor checked.
  - 10.2.0 is the first release whose `lib/config/config.js` checks a rule's
    `meta.languages` (read at each tag from 10.0.0 to 10.5.0); before it, a
    JavaScript rule turned on for a Markdown file would crash rather than stop
    with a config error.
  - **Rejected: `@typescript-eslint/utils`' `RuleCreator`,** a runtime
    dependency for a rule that reads only comment text and needs no type
    information.
- **jj-kit lints with the plugin's source**, as `.changeset/config.json` loads
  `jj-kit-changesets-changelog`'s source.
  - The plugin's workspace `exports` point at `src/index.ts`, and
    `publishConfig` swaps in `dist/` when pnpm packs it, so
    `jj-kit-eslint-config` and jj-kit's `eslint.config.ts` both import it by
    name and share one object ([#10], see
    [What the shared ESLint config holds](eslint-config.md)).
  - Consumers load the built `dist/`.
  - ESLint's cache identifies a plugin by its `meta` name and version, which
    stay the same while the source changes, so `eslint.config.ts` adds a hash of
    the plugin's `src/` to the version as build metadata, and a rule edit
    invalidates `.eslintcache`.
    - It rewrites `meta.version` on the plugin object itself, since
      `recommended` registers that object as `jj-kit` and ESLint refuses a
      second, different object under the same key.
  - **Rejected: linting with the built `dist/`** through a `workspace:*` dev
    dependency, which would need `pnpm build` before every `pnpm lint`,
    `pre-commit` hook and CI lint job, and would lint with a stale build.
- **A rule moves into the plugin once more than jj-kit uses it.**
  - `pinned-uses` moved in with [#10], as `jj-kit/pinned-uses`, which
    `jj-kit-eslint-config` turns on for GitHub's YAML, since every consumer pins
    actions by SHA.
    - Its `meta.languages` is `yml/yaml`, eslint-plugin-yml's language, so
      turned on for another language it stops ESLint with a config error.
    - Its listener's parameter is `unknown`, since ESLint's types know only
      ESTree nodes, and one type guard narrows it, with no branch the 100% gate
      can't reach.
- **`multi-key-item-spacing` wants a blank line around a YAML list item that's a
  mapping with more than one key**, as AGENTS.md's key order section states
  ([#44]), checked on 2026-11-30 against yaml-eslint-parser 2.1.0, the version
  jj-kit installs.
  - A multi-key item is a block or flow mapping with two or more keys, a merge
    key included, read through any anchor or tag; an alias counts as one key,
    since the rule can't see what it points to.
    - **Rejected: skipping flow mappings,** since the convention names no style.
    - **Rejected: counting an alias as multi-key,** since a false report is
      worse than a missed one for a layout rule.
  - Only block lists are checked; a flow list is Prettier's to lay out.
  - A blank line anywhere between the earlier item and the later item's `-`
    counts, above or below a comment between them; one between a lone `-` and
    the item it starts doesn't.
    - **Rejected: requiring it directly above the next item,** since a comment
      usually describes the item below it, so the blank line belongs above the
      comment.
  - An item's last line is the line of its last non-whitespace character, since
    a keep-chomping block scalar, `|+`, ends its `loc` past its trailing blank
    lines, which are part of its value[^yaml-chomping].
  - It's fixable: the blank line goes after the earlier item, below any comment
    indented inside it.
    - It isn't fixed right after a `|+` scalar, whose value the blank line would
      join, and the rule still reports it; below a comment indented inside the
      item, which ends the scalar, the blank line is outside its value, so it's
      fixed there[^yaml-chomping].
  - An empty item, `-` alone, has no position, so the gaps on both its sides go
    unchecked.
  - **Rejected: forbidding a blank line between single-key items,** since
    AGENTS.md says they may sit together, not that they must.
- **`emoji-job-step-names` wants every job's and named step's `name` to open
  with an emoji**, as AGENTS.md's CI section states ([#44]).
  - It checks `jobs.<id>.name`, `jobs.<id>.steps[<n>].name` and
    `runs.steps[<n>].name`, by the pair's key path from the document's root,
    read through any anchor or tag.
    - **Rejected: telling a workflow from an action by its file path,** since
      the key path is enough, and a `name` under `with:`, a matrix, an
      environment or a service never matches it.
    - **Rejected: checking top-level `name`s and issue forms too,** since the
      convention covers jobs and steps, and widening it is a new convention for
      the owner to state first.
    - **Rejected: reporting unnamed steps,** since AGENTS.md asks every step to
      be named only in the kit's own actions.
  - An emoji is a whole sequence from Unicode's `RGI_Emoji` set[^unicode-emoji],
    matched with `/^\p{RGI_Emoji}/v`, checked on Node 26.13.1 on 2026-11-30:
    keycaps, flags, ZWJ sequences and skin tones pass, and a symbol with a text
    default, such as `☁`, passes only with U+FE0F after it.
    - **Rejected: `\p{Emoji}`,** which matches a bare digit, `#` or `*`.
    - **Rejected: `\p{Extended_Pictographic}`,** which misses keycaps and flags
      and passes a bare `©` or `™`.
    - **Rejected: passing a text-default symbol without U+FE0F,** since many
      platforms draw it as plain text.
    - **Rejected: requiring a space after the emoji,** which the convention
      doesn't ask.
  - A number, a boolean or a `${{ }}` expression is reported, a number or
    boolean quoted as written, an empty, blank or null `name` counts as none,
    and an alias value is reported, since the rule can't follow it.
  - A key written as an alias, such as `*n :` after `x: &n name`, is read as the
    key its anchor marks, the last one before it, an earlier document's
    included, as `pinned-uses` reads one; both rules share that lookup in
    `yaml-node.ts` ([#175]).
  - Only a `jobs` mapping's values are jobs, so a `name` in a `jobs` list isn't
    checked.
  - It isn't fixable, since it can't pick the emoji.
- **`no-dotted-jsdoc-param` reads fenced code blocks as TSDoc's own parser
  does**, checked against `@microsoft/tsdoc` 0.17.1 on 2026-11-28, since it
  lints TSDoc comments.
  - A fence is ` ``` ` right after the line's `* `, with no backtick in its info
    string, and the next such line closes it, even with text after it.
  - A fence that never closes hides nothing, and a `@param` indented four spaces
    is still checked: TSDoc reports the missing fence and reads both as block
    tags.
  - A `@param` partway through a line, after a space or a `*`, is a block tag
    too, such as one after a single-line block's summary, so the rule reports
    it; one glued to a word or inside an inline code span isn't.
  - **Rejected: CommonMark's rules,** with `~~~` fences, longer backtick fences,
    fences that run to the end and indented code blocks, which hide `@param`
    tags TSDoc reads.
- **`no-blank-line-in-import-group` reports a blank line between two imports of
  one `perfectionist/sort-imports` group unless a comment follows it, and
  deletes it** ([#59], decided in its run, which the owner delegated).
  - **As of 2026-11-30,** against perfectionist 5.14.0, read in its `dist/` and
    run through a probe of about 30 import shapes beside `sort-imports` and
    `@stylistic/lines-around-comment`, each ending clean after `eslint --fix`
    and Prettier.
  - It answers the blank line [#56] let through: `jj-kit-eslint-config` sets
    `sort-imports`' `newlinesInside: "ignore"` so a comment can take the blank
    line above it (see [What the shared ESLint config holds](eslint-config.md)).
  - **It runs perfectionist's own `sort-imports` inside its `create`**, through
    a context that inherits from its own with `options` and `report` replaced,
    and keeps only that rule's `extraSpacingBetweenImports` reports.
    - The inner run gets the rule's options with `newlinesBetween: "ignore"`,
      and `newlinesInside` mapped at each level, global or a group's own: `0`
      where the repo set `"ignore"`, and `"ignore"` elsewhere. perfectionist's
      `getNewlinesBetweenOption` reads `newlinesInside` only for two imports of
      one group index, so each such report is a blank line inside a group whose
      spacing the repo left unchecked, and nothing else.
    - Every other group, on a number or perfectionist's default `0`, is checked
      by `sort-imports` itself, since `computeNewlinesInsideOption` takes a
      custom group's value, then a group object's, then the global one; checking
      it here too would report it twice, or delete a blank line the group asks
      for.
    - The global value falls back to `settings.perfectionist.newlinesInside`, as
      perfectionist's own does; `"newlinesBetween"` as a `newlinesInside` value
      reads as `"ignore"` when `newlinesBetween` is `"ignore"`, as
      perfectionist's `computeGlobalNewlinesInsideOption` reads it, and as
      checked by `sort-imports` otherwise.
    - `{ newlinesBetween }` separators in `groups` are dropped from the inner
      run, since they set spacing between groups, which `sort-imports` itself
      checks.
    - With `partitionByComment`, a comment starts a new partition and
      perfectionist reports no spacing across one, so a blank line under it is
      left alone.
    - `partitionByNewLine`, in the options or in `settings.perfectionist`, turns
      it off: a blank line is then a partition, and perfectionist refuses it
      beside `newlinesInside`.
    - The inner run's `context.id` is the kit rule's, so its `eslint-disable`
      lookup names the kit rule; that changes only which imports it treats as
      unsortable, never the spacing it reports.
    - A test checks `sort-imports` still declares `extraSpacingBetweenImports`,
      since a rename would silently turn the rule into a no-op.
    - **The two rules must share options:** on different `groups`, the kit rule
      can read the blank line between two of the repo's groups as inside one,
      delete it, and `sort-imports` add it back, so `--fix` loops (run on the
      probe); `jj-kit-eslint-config` passes both one merged object, set through
      its `sortImports` option ([#69]), and the config's README and the rule's
      page say so.
    - A `require()` declaration counts as an import, a function body's included,
      since `sort-imports` registers it, and so does a side-effect import, which
      it groups but never moves; that's what `sort-imports` reported itself
      before [#56].
    - The inner run doubles `sort-imports`' work on each file; accepted, as
      small next to typed linting.
    - It loads perfectionist from the plugin's own folder, so where a package
      manager nests a second copy, the two rules could group by different
      versions; pnpm links one copy through the peer.
      - **As of 2026-12-02, [#65] checked it in a pnpm 12 install of both packed
        tarballs:** pnpm links `jj-kit-eslint-config`'s own perfectionist beside
        the plugin, so both resolve one real path, and the rule reports and
        fixes a blank line inside an import group.
      - npm, Yarn and pnpm's hoisted linker are unchecked.
    - Its `meta.languages` is `js/js`, as above, so ESLint refuses it on a file
      another language plugin parses.
  - **It reports each run of blank lines between the pair whose next line starts
    no comment**, so a blank line above a comment or an ESLint directive passes
    and one under a comment fails; an empty line inside a block comment is the
    comment's text, never a blank line, and a block comment before the import on
    its own line stands under no blank line.
  - **Its fix deletes only the runs it reports**, `fixable: "whitespace"`: where
    it overlaps `sort-imports`' rewrite of the imports in one `--fix` pass,
    ESLint applies one and its next pass the other.
  - **It takes `sort-imports`' own options schema**, read through a
    `meta.schema` getter, so a repo passes both rules one object; without
    perfectionist the getter returns `false`, so a tool that reads every rule's
    meta still loads the plugin.
  - **It's left out of `recommended`**: it needs perfectionist, and the repo's
    own `sort-imports` options, which `recommended` can't know.
    - perfectionist loads through `createRequire` the first time ESLint reads
      the rule, Node 26 loading its ESM build through `require`, so the plugin
      still loads without it (run on the built `dist/` in a folder with no
      `node_modules`, and in [#65]'s packed plugin-only install, with neither
      perfectionist nor eslint-plugin-yml), and turning the rule on without it
      fails in `create`, naming the package.
  - **Rejected: restating perfectionist's default groups in the rule**, which
    drift the day perfectionist or a repo changes `groups`, `customGroups` or
    `internalPattern`.
  - **Rejected: importing perfectionist's `GroupMatcher` and its helpers**,
    which its `exports` map doesn't reach: it lists only `.`, `./alphabet` and
    `./package.json`.
  - **Rejected: wrapping `sort-imports` and dropping its reports above a
    comment**: its fix is one merged rewrite of every import
    (`create-fix-provider.js`), which still deletes the blank line above the
    comment, so `--fix` would loop with `lines-around-comment` as it did before
    [#56].
  - **Rejected: asking perfectionist for a `newlinesInside` mode that allows a
    blank line only above a comment**, which would wait on a release jj-kit
    doesn't control; the kit rule can go if one ships.
  - **Rejected: no rule**, leaving [#56]'s line as the answer: a blank line
    inside a group reads like a group boundary that isn't one, and a re-sort by
    `--fix` can leave one behind.
- **`lines-around-comment` wants a blank line above a comment, as
  `@stylistic/lines-around-comment` does, except where the comment opens a value
  or a list** ([#123], the owner chose on 2026-12-10).
  - **As of 2026-12-10,** against `@stylistic/eslint-plugin` 6.0.1, read in its
    `dist/rules/lines-around-comment.js`, and Prettier 3.10.1, through a probe
    of 60 comment positions, each formatted by Prettier, then linted.
  - Prettier deletes a blank line right after a token that leaves a value or a
    list open, so stylistic's rule and `pnpm format` undid each other there;
    stylistic's options can't say where a comment sits, since `ignorePattern`
    tests its text and `allowTypeStart` covers only a `{ … }` type literal.
  - **It runs stylistic's own rule inside its `create`**, as
    `no-blank-line-in-import-group` runs `sort-imports`, through a context that
    inherits from its own with `report` replaced, and takes stylistic's options
    schema, so it takes the same options.
    - It drops only a `before` report on the comment's node whose previous token
      leaves a value or a list open: any punctuator but `,`, `;`, `)`, `]`, `}`,
      `.`, `?.` and `...`; `as`, `satisfies`, `in` and `instanceof`; a comma in
      type parameters, type arguments or a sequence expression, which Prettier
      joins with no blank line; a template's `${`; and a JSX element's name
      above its first attribute.
    - A punctuator or word that's the last token of the innermost node holding
      it ends an operand instead, so the report stands: a postfix `!`, `++` or
      `--`, a `>` closing type arguments, the `:` of a `case` with no
      statements, and a variable named `as`, after each of which Prettier keeps
      the blank line, as in a non-null member chain or a file formatted with
      `semi: false`.
    - After the excluded punctuators Prettier keeps the blank line, between
      statements, arguments, elements, a union's members and a member chain's
      links, so the report stands; a comment under a brace-less `if` still
      fights, but `jj-kit-eslint-config` turns on `curly: "all"`.
    - Every other report, `after` included, passes through with its fix, and so
      does a report by a `loc` or a plain message, so a stylistic release that
      changes its reports' shape falls back to stylistic's own checks; a test
      pins 6.0.1's messages and schema.
  - `@stylistic/eslint-plugin` is an optional peer at `^6.0.1`, loaded through
    `createRequire` when the rule is first read, and its schema falls back to
    `false` without it, as `no-blank-line-in-import-group`'s does for
    perfectionist.
  - It stays out of `recommended`, which would turn it on with stylistic's
    default options and need the optional peer.
  - A test runs it and stylistic's rule over a corpus of positions formatted by
    Prettier, so it never asks for a blank line Prettier deletes, and
    stylistic's reports show where each exemption is needed.
  - **Rejected: wrapping stylistic's rule only for a type alias's `=`**, the
    issue's own case, which leaves every other opener fighting Prettier.
  - **Rejected: writing the rule from scratch**, which copies stylistic's line
    logic to change one report.
  - **Rejected: asking stylistic for an option**, which would wait on a release
    jj-kit doesn't control; the kit rule can go if one ships.
- **`header-comment-spacing` wants a blank line between a file's header comment
  and its first import, re-export or declaration**, which
  `perfectionist/sort-imports`, `sort-exports` or `sort-modules` would otherwise
  move the header with when another statement sorts above ([#216] for imports,
  [#217] for the rest and `//` pragmas).
  - **As of 2026-12-15,** against perfectionist 5.14.0, read in its
    `dist/utils/get-node-range.js`, `dist/rules/sort-imports.js` and
    `dist/rules/sort-modules/compute-node-details.js`, and through a test that
    runs the rule beside each row's sorter over a corpus of 105 file openings,
    and beside TypeScript 6.0.3's own pragma reader over 25 `//` comments.
  - The first statement is the program's first after its directive prologue,
    when it's a node one of the sorters registers:
    - `sort-imports`: an import, an `import x = require()`, or a declaration
      whose first declarator is `require("<literal>")`;
    - `sort-exports`: an `export * from`, or an `export { … } from`, but not an
      export of local names, which it leaves alone (probed);
    - `sort-modules`: a named interface, type alias, enum, class or function,
      `declare function` included, bare or under `export` or `export default`;
      an anonymous default export, a namespace, a variable and an `export =`
      split its sort, and an arrow function is sorted only under
      `sortArrowFunctions`, which the kit leaves off (probed).
  - **It walks the comments above it as perfectionist's `getNodeRange` does:**
    up from the statement while each comment ends on the line right above the
    next, stopping at a blank line or an `eslint-disable` or `eslint-enable`
    comment, skipping a shebang and a comment after code on its line.
    - A class whose decorators come before its `export`, as `@d export class`,
      is walked from its first decorator, as `getNodeRange` walks it, since
      typescript-eslint starts the export's range after them ([#217]'s edge-case
      pass).
    - It reads a toggle as `getEslintDisabledRules` does: cut before a `--`
      justification and trimmed, the keyword alone or a literal space and its
      rules, so `eslint-disable` with a tab or a line break after it doesn't
      stop the walk, and is reported as a header.
  - It reports the lowest comment in that run that can be a header, so the blank
    line goes above whatever belongs to the statement: a block that isn't a
    directive for the next line, one opening with `eslint-disable-next-line`,
    `oxlint-disable-next-line`, `@ts-expect-error`, `@ts-ignore`,
    `prettier-ignore`, a coverage `ignore next`, `biome-ignore`,
    `deno-lint-ignore` or `tslint:disable-next-line`, or a `//` line that's one
    of TypeScript's file pragmas.
    - A file-wide directive block, such as `/* istanbul ignore file */`,
      `/* oxlint-disable x */` or `/* @jsxImportSource x */`, counts as a
      header, since the sorter drags it below code too; TypeScript reads
      `@ts-nocheck` in no block at all (probed), so a `/* @ts-nocheck */` is
      only a header like any other.
    - **TypeScript's file pragmas are every `commentPragmas` entry 6.0.3 reads
      from a `//` comment** (listed by a run): `// @ts-check` and
      `// @ts-nocheck`, read as its `singleLinePragmaRegEx` reads them, and
      `/// <reference … />`, `/// <amd-dependency … />` and
      `/// <amd-module … />`, read as its `tripleSlashXMLCommentStartRegEx` does
      ([#217]).
      - Once moved below an import, TypeScript stops reading one: a
        `// @ts-nocheck` there no longer hid a type error, and a `// @ts-check`
        there in JavaScript no longer found one (probed).
      - The `@ts-` names reuse `long-comment-block`'s spelled-out letters, so
        `@tſ-check` isn't one and `@ts-check` with a Kelvin sign for its `k` is,
        as TypeScript's `toLowerCase` reads them.
      - The test checks the rule against TypeScript's `sourceFile.pragmas` and
        names its one over-report, an AMD pragma missing the argument TypeScript
        requires, which costs only a blank line; a pragma under a directive
        prologue, which TypeScript ignores, is reported too, since the sorter
        still drags it.
      - The JSX pragmas are TypeScript's `MultiLine` kind, read from blocks
        only, so they need no `//` case.
    - **The lowest doc comment above a first statement other than an `import`
      stays attached**, and the header is the candidate above it, for the reason
      the first function's is kept below: it documents the statement, as a
      `require`'s `@type`, a function's JSDoc or a re-export's `@internal` does,
      and TypeScript reads one across a blank line, so once split off, the
      sorter would leave it on whatever statement comes first.
      - TypeScript 6.0 reads a `require`'s `@type` across a blank line (probed
        with `tsc --checkJs`), and `stripInternal` drops a
        `/** @internal */ export * from` across one too, so a split-off tag
        lands on whichever re-export sorts first (probed, [#217]).
      - One holding a file-level tag opening one of its lines as a block tag
        does, or a JSX pragma, is still the header ([#216]'s review, widened in
        [#217]'s edge-case pass): JSDoc's `@file`, `@fileoverview` (and
        Closure's `@fileOverview`), `@overview`, `@module`, `@license` and
        `@copyright`, TSDoc's `@packageDocumentation`, and the pragmas Jest,
        Vitest and Prettier read from a file's first docblock,
        `@jest-environment`, `@vitest-environment`, `@format` and `@prettier`
        (their placement assumed, not checked); the same word in prose or a
        scoped package's name, such as `@module/core`, isn't one.
      - `@author` and `@see` stay out, since they also document a single
        declaration.
      - So a barrel's header written as a plain doc comment above its first
        `export * from` goes unreported and moves: the rule can't tell it from a
        re-export's own doc comment, and the page says to tag it
        `@packageDocumentation` or add the blank line.
      - **Rejected: every doc comment above a re-export as a header, as above an
        import**, which splits a re-export's `@internal` or `@deprecated` off,
        so `stripInternal` then drops the wrong re-export.
      - **Rejected: a header unless it holds a release tag such as
        `@internal`**, another tag list to keep in step, for the few barrels
        whose header is a doc comment.
  - **The fix rewrites the run from its top comment to the header, adding the
    file's own line break**, rather than inserting one after the header.
    - The sorter's fix starts at the run's top, so an insert inside its range is
      dropped in a `--fix` pass where both report, and the header moves anyway;
      a fix with the same start and a sooner end is applied first.
    - The test checks both in one `verifyAndFix` pass leave the header first
      with nothing reported.
  - **It reports whether or not a move is pending**, such as above a sole import
    or a side-effect import, or under a repo's `partitionByComment`, since the
    blank line is harmless; the test names each row where it reports and the
    sorter moves nothing, or the sorter moves a directive the rule leaves
    attached, and checks every other row agrees.
  - It's in `recommended`, since it reads only comments and needs no other
    plugin, unlike `no-blank-line-in-import-group`.
  - Its `type` is `layout`, it's `fixable: "whitespace"` and it takes no
    options.
  - **Rejected: reporting every `//` header**, since a `//` line right above a
    file's first statement most often belongs to that statement; only
    TypeScript's file pragmas are reported ([#217]).
  - **Rejected: only the pragmas [#217] named, `/// <reference … />` and
    `// @ts-check`**, which leaves `// @ts-nocheck` and the AMD pragmas, which
    break the same way.
  - **Rejected: every first statement, whichever sorter registers it**: simpler
    and immune to a sorter's new node, but it reports headers no sorter can
    move, such as above `run();`, so the rule follows each sorter's own node
    test and the corpus pins it to them.
  - **Rejected: following `sortArrowFunctions`**, since the rule takes no
    options and the kit leaves it off; a repo that turns it on gets no report
    above a first arrow function.
  - `sort-decorators` already skips the first node's highest block comment, so
    it needs no case of its own; a `//` pragma above a class's decorators is a
    sorted declaration's header, which the rule reports.
  - `jj-kit-eslint-config` turns the rule on in its `sortModulesMainLast`
    scripts too, where it turns `sort-modules` on for JavaScript ([#217]); no
    `sort-imports` runs on those JavaScript scripts, so the rule's report above
    a first `import` is one where nothing is pending.
  - **Rejected: a perfectionist option**: `sort-imports` 5.14.0 has none, and
    its shared fixer's `ignoreFirstNodeHighestBlockComment` is set only by
    `sort-decorators`.
- **`no-dotted-jsdoc-param` is not fixable**, as every copy before it was:
  moving the text means finding the matching property, deleting rather than
  moving it when the type is imported, and re-wrapping prose.
- **`no-first-only-replace` reports a `.replace` whose string pattern is one
  that code nearly always means to replace everywhere** ([#256]), since a string
  pattern changes only the first match, and CodeQL found two such calls in
  [#216]'s pull request that lint, probes and review had all missed.
  - **It reports the patterns CodeQL's `js/incomplete-sanitization`
    does,**[^codeql-incomplete-sanitization] plus `\r\n`: one character text is
    escaped or cleaned of, a step up a path, and a URL escape on either side.
    - **As of 2026-12-28,** that reported none of jj-kit's 68 calls with a
      string pattern, nearly all of which mean the first match.
    - **Rejected: reporting every string pattern,** which would catch a missed
      match of any text. It would report all 68 of those calls, and each would
      need a comment turning the rule off.
  - **It leaves alone what CodeQL does:** a lone removal of a `\n`, `%` or `$`,
    a pair of marks taken off a value, and a call in a loop that assigns back to
    what it reads. The kit adds a lone removal of `\r\n` and an empty pattern.
    - The loop matters most: `*-*` filled in from two values, one each round,
      gives `1-2`, while `replaceAll` gives `1-1` (run on 2026-12-28), so the
      suggestion would break working code.
    - A call that reads what the loop declares, such as `row.name` over rows, or
      an item by the loop's own index, such as `lines[i]`, is still reported,
      since nothing carries over; any other index, such as `lines[i + 1]`,
      isn't.
    - Unlike CodeQL, it follows no value from one statement to the next or
      through a condition, so a chain split that way can be reported here only.
  - **A call that means the first match takes an `eslint-disable-next-line`**
    with its reason, since nothing in the code tells the two apart.
  - It suggests `replaceAll` and has no fix, since that changes what the code
    does.
  - It's in `recommended`, since it reads only the file's syntax; it reads no
    types, so it can't tell a string from another object with a two-argument
    `replace`.
  - A regex with no `g` flag, which CodeQL reports too, is left to [#328].
  - **Rejected: eslint-plugin-unicorn's `prefer-string-replace-all`**, an
    existing rule the kit would only have to turn on. It asks for `replaceAll`
    only where the pattern is a regex with the `g` flag, and its docs list a
    string pattern as correct (read on 2026-12-28).
  - **Rejected: ESLint's own `no-restricted-syntax`**, a rule that bans whatever
    code a selector matches, which would need no new code. It can't suggest a
    change or see the loop, and a repo that sets it for its own bans would
    replace the kit's list.
- **`prefer-object-param` reports a named function with two or more parameters**
  ([#277]), so a call names each value, as AGENTS.md's code style states.
  - **A named function** is a `function` declaration, a default export, or a
    function bound to a variable with no written type. A `this` parameter isn't
    counted, since no caller passes it; an optional or a rest one is.
  - **It leaves alone a signature the author can't change:**
    - an inline callback, and a function handed over by name to a call, a
      variable or plain field, not an `accessor`, declared with a type, a
      template's tag, a JSX prop or a member, as `rows.sort(byName)` does;
      - A search of the owner's checkouts on 2026-12-30 found 136 declarations
        with several parameters. The 10 that were passed by name and never
        called were all comparators, replacers or other callbacks.
      - One that's called too is still left alone, since the receiver fixes how
        it's called.
      - It follows a name's uses in its own file only, so a function another
        file or a framework calls is reported, and so is one assigned to a typed
        variable after its declaration; a `const` with a written type passes.
    - a function whose return type is a predicate, as `value is Row`, since
      TypeScript's predicate names a parameter, never an object's key;
    - an overloaded function, whose signatures would all have to change
      together.
  - **A class's methods and constructor don't count,** nor an object's methods:
    a base class, an interface or a library often fixes them, and the syntax
    alone doesn't say so.
  - It has no fix, since every call would have to change with it, some in other
    files.
  - **Rejected: ESLint's own `no-restricted-syntax`**, a rule that bans whatever
    code a selector matches, which [#277] first proposed and needs no new code.
    A repo that sets it for its own bans would replace the kit's list, since
    ESLint doesn't merge a rule's options, and a selector can't see that a
    comparator is passed by name.
  - **Rejected: ESLint's own `max-params`**, an existing rule that caps how many
    parameters a function takes. It counts callbacks too, whose signature the
    caller fixes: 39 of them in jj-kit (run on 2026-12-30).
- **`long-comment-block` wants a comment of three lines or more to be a starred
  `/* … */` block, not stacked `//` lines**, as AGENTS.md's code style states
  ([#62], decided in its run, which the owner delegated).
  - **As of 2026-12-10,** read from its source and `RuleTester` rows; why
    `jj-kit-eslint-config` turns it on with a `partitionPattern`, and why not
    `@stylistic/multiline-comment-style`, wrapped or not, is in
    [What the shared ESLint config holds](eslint-config.md).
  - It's in `recommended`, since it reads only comments and needs no other
    plugin, unlike `no-blank-line-in-import-group`; a repo whose tests stack
    `// Given - ` phases sets `partitionPattern` to the plugin's
    `PHASE_PATTERN`, as `jj-kit-eslint-config` does, or `--fix` merges them.
  - Its `type` is `layout`, and it's `fixable: "code"`.
  - A run is own-line `//` comments on lines in a row at one column; a block
    comment, a gap, a `///` line, a `//# sourceMappingURL=` or `sourceURL=`
    line, its legacy `//@` form, or a directive ends it, a line
    `partitionPattern` matches starts a new one, and a `//` after code on its
    line never joins one.
  - `--fix` turns a run of `minLines` lines or more into a starred block at the
    run's indent, with the line break between the run's own lines; a space, `*`
    and a space take the place of `//` and one space after it, so a line keeps
    its column, or moves one right where no space followed `//`.
  - **Two runs are reported without a fix:**
    - one holding `*/`, which would end the block early;
    - one that a `@ts-expect-error` or `@ts-ignore` above it still reaches, read
      in any kind of comment TypeScript reads it in, a trailing one included,
      since TypeScript doesn't look past a block's lines to find it (run on
      2026-11-30 with TypeScript 6.0.3, in [#62]'s run).
  - **A suppression reaches a run as TypeScript's walk back reaches it**
    ([#101]): past lines that are blank or open with `//` once trimmed, read as
    text, as TypeScript 6.0.3's `markPrecedingCommentDirectiveLine` walks back
    from an error's line, stopping at any other line.
    - So a line of a block or of code between stops it, but not one that opens
      with `//`, such as a template literal's, a string's, JSX text's or a
      block's later line.
    - Only the latest suppression above a run counts, since an earlier one is
      reached only through the latest one's line.
    - Lines below the run aren't read: a block or code between the run and the
      error stops TypeScript, but the run still counts as reached, which only
      leaves it unfixed.
    - A shebang isn't read as a suppression, since TypeScript reads none there.
    - Checked on 2026-12-10 with TypeScript 6.0.3, in [#101]'s run, by a probe
      that type-checked 110 cases, 22 shapes over five line breaks, before and
      after a fold by hand and by `--fix`: on `main` the rule's reach differed
      from TypeScript's in 55 and its fix changed TypeScript's errors in 20, and
      with the change in none.
    - **Rejected: counting any comment between as reaching**, the rule before
      [#101], which left a run past a block unfixed and folded one past a code
      line that opens with `//`, turning the suppression off.
    - **Rejected: also stopping at a block's line but keeping the
      code-ends-below check**, which still misses a code line that opens with
      `//`.
  - **A block's `@ts-expect-error` or `@ts-ignore` is read where TypeScript's
    scanner reads it** ([#83]): a one-line block's from its start, after any `/`
    and `*`, and a multi-line block's only from its last line, after its indent
    and any `/` and `*`, a `/**` or `/*!` block's included.
    - So a block whose last line is `@ts-expect-error */` leaves the run below
      unfixed, and one that opens with `@ts-ignore` and goes on to prose
      doesn't.
    - The directive still reaches a run when code follows it on its own line,
      since TypeScript reads the directive's line whatever else it holds.
    - Checked on 2026-12-10 with TypeScript 6.0.3, in [#83]'s run, by two
      probes: one compared the rule's read with the scanner's
      `commentDirectives` over 27 block shapes, and one type-checked 14 files
      before and after `--fix`; on `main` 9 and 8 differed, and with the change
      none.
    - **Rejected: reading a suppression anywhere in a block**, since a block
      that only names `@ts-ignore` in prose would leave a later run unfixed for
      nothing.
  - **A multi-line block on its own line that isn't starred is reported too,
    with no fix**: starred means `/*` and `*/` on lines of their own, and `*`
    opening every line between.
    - A `/**` doc block, a `/*!` license block, a directive block, a one-line
      block and a block after code are left alone.
    - A block that holds a `@ts-expect-error` or `@ts-ignore` on its last line
      is a directive block too, since starring it would leave ` */` alone on its
      last line, moving the directive off the line TypeScript reads ([#83]).
    - **Rejected: fixing a bare block,** since none was in the repo when the
      rule was added, and rebuilding its indentation is guesswork.
  - **It reads directives from two lists:**
    - a block that opens with one from a broad list, such as `eslint-disable`,
      `global`, `exported`, `jshint`, `istanbul`, a webpack magic comment, or
      one of the `//` list's other linters' suppressions or `#region`, is that
      tool's to shape;
    - a `//` line ends a run only on a narrower one: ESLint's and oxlint's
      `enable` and `disable` comments, TypeScript's `@ts-` directives,
      `prettier-ignore`, coverage `ignore`s and `node:coverage` comments,
      `#region` and `#endregion`, and Biome's, Deno's and TSLint's suppressions,
      since `global`, `exported` or a bare `eslint` open prose such as
      `// global state`.
    - **A `//` line's `@ts-expect-error` or `@ts-ignore` ends a run however its
      name runs on**, such as `@ts-ignore-next` or `@ts-expect-errors`, since
      TypeScript reads one with no boundary after the name, but not after `//*`,
      which TypeScript doesn't read; `@ts-nocheck` and `@ts-check` end one in
      any case, but only by their whole name, as TypeScript reads them: it reads
      `// @TS-NOCHECK`, but not `// @ts-nocheck-foo` or `// @ts-check.` (run on
      2026-12-03 with TypeScript 6.0.3, in [#81]'s run).
    - The broad list is based on `@stylistic/eslint-plugin` 6.0.1's, read in its
      `dist/utils.js`, but isn't a copy: stylistic's takes any text opening with
      `eslint`, such as prose naming `eslint-plugin-yml`, has `jscs`, names each
      webpack magic comment, and reads `node:coverage` only before `disable`,
      `enable` or `ignore next`.
    - **The broad list takes oxlint's `enable` and `disable` keywords, Biome's,
      Deno's and TSLint's suppressions and `#region` from the `//` list**
      ([#83]), though not every one is read in a block, as of 2026-12-10:
      - oxlint reads "line comments (`//`) and block comments
        (`/* */`)"[^oxlint-ignore-comments];
      - Deno reads `deno-lint-ignore` in a block, but not
        `deno-lint-ignore-file`, by `parse_ignore_comment`'s
        `allow_block_comment`[^deno-lint-ignore-directives];
      - TSLint shows `/* tslint:disable */` in a block, and its `disable-line`
        and `disable-next-line` only after `//`[^tslint-rule-flags];
      - Biome's docs show a block suppression only for CSS[^biome-suppressions];
        a JS one is unchecked;
      - TypeScript's outlining reads `#region` only after `//`, by
        `parseRegionDelimiter` in TypeScript 6.0.3.
      - **Rejected: adding only those a tool reads in a block,** since a match
        only leaves a block out of the bare report, and a prose block rarely
        opens with these words.
      - oxlint's bare `oxlint` config comments aren't in it, as a bare `eslint`
        is, so `/* oxlint … */` prose stays bare.
    - **TypeScript's four `@ts-` names stay in the broad list** though
      TypeScript reads none at a block's opening when it has more than one line,
      and never reads `@ts-nocheck` or `@ts-check` in a block, whose pragmas it
      marks `SingleLine` in TypeScript 6.0.3: a match only leaves a block out of
      the bare report, which is safe.
    - **Deno's type pragmas, `@ts-types=`, `@ts-self-types=` and the legacy
      `@deno-types=`, end a `//` run and make a block a directive block**
      ([#94]), through a pattern of their own beside both lists, since Deno
      reads one only at a comment's start, which a starred block's `*` hides, as
      of 2026-12-10[^deno-graph-type-pragmas]:
      - `@ts-types` and `@deno-types` from only the last leading comment of each
        dependency deno_graph collects, such as an `import`, an `export … from`
        or a `require()`, and `@ts-self-types` from any leading comment of a
        JavaScript file's first statement, of either kind;
      - in any case, with the `i` flag, since Rust's case-insensitive search
        uses Unicode's simple case folding, as JavaScript's `iu` does, so
        `@tſ-types=` counts, unlike TypeScript's `@ts-nocheck`, whose letters
        are spelled out for `toLowerCase`;
      - with `[\s\u0085]` for whitespace, since Rust's Unicode `\s` takes U+0085
        and JavaScript's doesn't; JavaScript's extra U+FEFF only ends a run Deno
        wouldn't read.
      - It matches through the `=`, not the value, as the other suppressions are
        read by their opening, so prose naming one without its `=` still folds,
        and a malformed one only leaves its run unfixed.
      - Checked by a probe of `--fix` against a port of deno_graph's read over
        20 shapes, CRLF, a shebang and a dynamic `import()` included: on `main`
        14 changed Deno's read and 3 blocks Deno reads were reported bare; with
        the change none.
      - **Rejected: the `//` list alone,** since the bare report would ask for a
        block Deno reads to be starred, which hides it.
      - **Rejected: JavaScript's `\s` alone,** since it misses U+0085, which
        Deno reads, so the rule would fold that pragma.
    - **JSX pragmas, `@jsx`, `@jsxFrag`, `@jsxImportSource`, `@jsxRuntime` and
      Deno's `@jsxImportSourceTypes`, end a `//` run wherever they sit in its
      line, and make a multi-line block that holds one anywhere a directive
      block** ([#109]), through a pattern of their own, since each tool that
      reads them reads them only in a block, so a fold turns a `//` one on, as
      of 2026-12-10:
      - TypeScript 6.0.3 reads its four, its only multi-line pragmas, in any
        case, from the first `@name` on any line of a block in the file's
        leading comments, never from a `//` line, by a probe of
        `createSourceFile`'s `pragmas`;
      - deno_graph 0.111.1 reads `@jsxImportSource` and `@jsxImportSourceTypes`
        through `(?i)^[\s*]*`, at a block's start, from the first statement's
        leading block comments, in JSX and TSX files[^deno-graph-jsx-pragmas];
      - swc, which Deno transpiles JSX with, reads `@jsx`, `@jsxFrag`,
        `@jsxImportSource` and `@jsxRuntime` from each line of a block that
        opens with `@jsx` after one `*`, case-sensitively, skipping a `//`
        comment[^swc-jsx-directives].
      - The name ends at whitespace, U+0085 included, or at the line's end,
        since each tool takes a bare name's value from the next text, such as a
        starred line's `*`; the `iu` flags take every case each tool reads, as
        for Deno's type pragmas, and `@jſx` too, which no tool reads, which only
        ends a run.
      - A block that holds one is a directive block, since starring it can
        change the value read: TypeScript reads `h` from `/* @jsx` over `h */`,
        but `*` once starred, and `h*/` from a `*/` glued to the value, but `h`
        once starred.
      - Checked by a probe of `--fix` against TypeScript itself and ports of
        deno_graph's and swc's reads, over 29 shapes at `minLines` 2 and 3 and a
        seeded fuzz of 20,000 runs: on `main` 48 of the 58 shape and `minLines`
        cases and 68 runs changed a read and both block shapes were reported
        bare; with the change none. The ports, not Deno or swc themselves, ran.
      - **Rejected: withholding the fix for a run that holds one,** since the
        run would stay reported, and starring it by hand turns the pragma on.
      - **Rejected: a pragma only at the line's start,** since TypeScript reads
        one anywhere in a block's line.
      - **Rejected: only in the file's leading comments,** where each tool reads
        them, since each tool's leading comments differ and prose naming a
        pragma, which only splits a run, is rare.
      - Babel's, esbuild's, oxc's and Bun's reads are unchecked.
  - **Options:**
    - `minLines`, an integer of at least 2, 3 by default; the report counts the
      run's lines, while `meta.docs.description` states the default;
    - `partitionPattern`, compiled with the `u` flag, whose matching `//` line
      starts a new run, so a test's stacked `// Given - ` phases stay apart,
      with `PHASE_PATTERN` (see `test-phase-comments` below).
      - The schema checks only that it's a string, so an invalid pattern throws
        from the rule's `create`, naming the rule and the option, with the
        `SyntaxError` as its `cause`.
- **`test-phase-comments` asks every test for a comment that marks one of its
  phases**, such as `// Given - a failed entry` ([#274]), since a suite of 98
  tests with none reached a PR in a personal project.
  - **As of 2026-12-25,** checked over about 6,900 tests in the owner's repos,
    with `@vitest/eslint-plugin` 1.6.28 and Vitest 5.1.2.
  - One `Given`, `When` or `Then` is enough, alone or joined; `And`, `Setup` and
    `Cleanup` are phases but not enough alone.
  - A phase with no hyphen and description is reported on its own, and counts as
    the test's phase, so one mistake isn't reported twice.
  - **A phase right under another comment is reported, and `--fix` adds the
    blank line** (the owner chose on 2026-12-25), as the owner's standard asks;
    AGENTS.md had allowed stacking, and 183 of jj-kit's phases were stacked.
    - **Rejected: allowing stacked phases,** which leaves the kit permitting
      what the standard forbids.
    - **Rejected: reporting them with no fix,** so the author joins or spaces
      them, which reads best but costs hand work at each one.
    - It reports only where another comment ends on the line above, which
      `lines-around-comment` skips, so no blank line is reported twice.
    - It leaves alone a phase that opens a block or a list, by
      `lines-around-comment`'s own test, since Prettier deletes a blank line
      there and the two would undo each other.
  - **`PHASE_PATTERN` is the one pattern for how a phase opens**, exported for
    `long-comment-block`'s `partitionPattern`, so the two rules read the same
    lines.
    - It matches a malformed phase too, or `--fix` would fold three bare ones
      into a block before anyone read the reports.
    - A phase needs the line's end, a colon or a dash after its name, so prose
      such as `// When the cache is cold` isn't one, nor is
      `// Then -1 is returned`, whose hyphen opens a number.
  - **It finds a test by name:** `test` or `it`, an import renamed from either,
    or a variable set from one, such as by `test.extend`, with Vitest's
    modifiers, and through a TypeScript cast, `satisfies` or `!`.
    - **Rejected: `@vitest/eslint-plugin`'s own finder,** which it doesn't
      export; a test in `jj-kit-eslint-config` runs the two over one list of
      calls, and names each one they differ on.
    - A test imported under another name, such as `dbTest`, is missed; none was
      in those repos.
  - **Rejected: checking the phases' order.** 8 of those tests are out of order,
    each with a check of its starting state or a second round, which is right.
  - **Rejected: following a named or wrapped function to its body,** which works
    only within one file; none of those tests has one.
  - It's out of `recommended`, since a config that lints every source file can't
    tell which are tests.
- **`table-test-description` asks each table's title for `$description`, and
  each row for a `description`** ([#275]), since five new tables in a personal
  project named their rows from raw values, in the same PR that wrote the rule
  down.
  - **As of 2026-12-27,** checked with Vitest 5.1.2 and `@vitest/eslint-plugin`
    1.6.28; 32 of jj-kit's 252 tables had no `$description`.
  - **A table of plain values, as `test.each(["a", "b"])("reads %s", …)`, is
    reported too,** since AGENTS.md's rule makes no exception for one, and a
    list held in a variable can't be told from a table of objects.
    - Vitest cuts a `$description` past 40 characters and never a `%s`, so a
      long value needs a short description beside it; [#319] is to lift the cut.
    - **Rejected: allowing `%s` over plain values,** which keeps 16 of jj-kit's
      tables shorter but leaves the rule guessing at any list it can't see.
  - **A row with no `description` is reported, when the table is written in
    place,** since TypeScript passes it where the test never reads the field,
    and Vitest names it `undefined`.
    - The title is reported first, and the rows only once it's right, so one
      mistake isn't reported twice.
    - Rows in a variable aren't followed.
  - **It reads a key as Vitest's formatter does,** so `$description.` with a
    full stop isn't one, since Vitest prints `undefined` for it, and neither is
    the one in `%$description`, since `%$` prints the row's number. A test runs
    one list of titles through both.
  - **It finds a table with `test-phase-comments`' finder,** which takes the
    names, modifiers and builders to look for, so `shuffle` counts for
    `describe` and not for `test`.
    - `suite` and `test.describe` count, which `@vitest/eslint-plugin` doesn't
      read; a test in `jj-kit-eslint-config` runs the two over one list of
      `describe` tables.
  - It has no fix, since only the author can describe a row.
  - It's out of `recommended`, as `test-phase-comments` is.
- **`max-regex-length` reports a regex that ends past column 80, its `max`
  option's default, and fixes a long alternation** ([#71]), since Prettier never
  wraps a regex literal or a string, and a 300-column regex reached review in
  [#62].
  - It reads a regex literal, and each string, template or `String.raw` piece of
    a global `RegExp` call's first argument, looking through a `+`, a
    conditional's branches, a `??` or `||`, the right of an `&&`, TypeScript's
    `as`, `satisfies`, `!` and `<type>`, an optional chain, a template's
    substitutions and an array whose `.join(…)` is called, but into no other
    call.
    - It reads `RegExp`, `globalThis` and `String` through
      `SourceCode#isGlobalReference`, in ESLint since 10.0.0, so a binding in
      scope that takes the name isn't read as the global, and a TypeScript
      type-only declaration, which binds no value, doesn't count; any tag but
      `String.raw` isn't read.
      - **Rejected: a hand-written scope walk for reading,** which read
        TypeScript's `interface RegExp` as shadowing and skipped every `RegExp`
        call in that file.
      - The fix's own check, whether a name it would write is bound where it
        writes it, still walks the scopes, skipping a type-only variable, since
        nothing there is a reference to resolve.
  - **It reads a named piece too** ([#86]), since a long regex otherwise left
    the check's reach just by being named, the shape its message asks for, and
    `jj-kit-eslint-config`'s 83-column `pathPattern` had passed:
    - a string, template or `String.raw` piece that's a `const` in the same
      file, or an element of a `const` array, when any read of its name reaches
      regex text through the same steps, followed from `const` to `const`, an
      array's through a `.join(…)`, a conditional's branch or a spread into
      another array;
    - the value of an object's key or a class's field, `accessor` or not, whose
      camelCase name ends in `Pattern`, such as `pathPattern`,
      `argsIgnorePattern` or `ignoreURLPattern`, ESLint's own name for an option
      holding regex text: a string, an array of them, or perfectionist's
      `{ pattern, flags }`, alone or in such an array, either under `as const`
      or `satisfies` or not, as perfectionist 5.14.0's option schema takes them;
      a bare `pattern` key isn't read elsewhere, since `eslint.config.ts` uses
      one for a glob.
    - Both are reported under `longPiece`, without a fix, since the flags that
      decide how regexpp parses the piece aren't known there.
    - A `let` or `var`, a destructured name, an import, a value read from an
      object and a function's parameter aren't followed.
    - [#71] had rejected reading a named piece, such as a constant or an array
      passed to a helper, which it couldn't tell from any other long string;
      following a name to its reads in the file tells them apart, though a piece
      passed to a helper's parameter, such as `long-comment-block.ts`'s pieces
      in `opensWithAny([…])`, still isn't read.
    - **Rejected: reading every `String.raw` template,** which reported
      `actions/lib`'s 83-column `String.raw` JSON fixture, which isn't regex
      text.
    - **Rejected: following a `const` alone,** which misses `pathPattern`, which
      `jsonc/sort-keys` reads, not a `RegExp` call.
    - **Rejected: an option naming the keys or names that hold regex text,**
      which every consumer would configure, and where a missed name passes
      silently.
    - **Rejected: a fix for a named piece,** which would guess its flags.
    - **Rejected: a per-file cache of which names reach regex text,** since only
      a piece past the limit walks, and each walk visits each name in its chain
      at most twice, once as text and once as an array.
  - It measures where the literal ends, its closing quote, backtick or slash, a
    template piece's `${` and a regex literal's flags included, in code points,
    with a tab as one.
    - It takes the smaller of that and a floor on where Prettier leaves it
      ([#89]): never further right than Prettier puts it, and exactly there on
      code Prettier has formatted, since `pnpm lint:fix` and the pre-commit hook
      run ESLint's fix before Prettier, which would otherwise split a short
      regex on an unformatted line.
      - The floor walks up from the regex, through what Prettier keeps on its
        line, such as a call's callee, a binary's first operand, a short key or
        `return `, to the first point Prettier can break at, such as after `=`,
        a binary operator, `?`, `:`, an opening bracket or a comma, and measures
        the code from there to the regex's end, joined onto one line, two
        columns past the line's indent.
      - Prettier 3.10.1 keeps a template, `String.raw` call or regex in a
        template's `${}` with the `=` or `:` before it, a value beside a key
        under its `tabWidth` plus three columns wide unless the value is a
        binary, and parentheses Prettier drops out of the count, such as
        `(/re/)!`'s.
      - The line's indent is the smaller of the indent it has and the levels
        Prettier can add on the way from its statement, one per node that opens
        a line of its own, and one per `.` a member chain breaks before; a
        binary's later operand in an assignment, a key's value, `return` or a
        statement's test shares its binary's indent.
      - A regex on a line of its own takes the line as it is, with no break
        point to move it.
      - On unformatted code it can miss a regex Prettier would leave past the
        limit, such as one in an object Prettier must break, which a lint of the
        formatted file, such as CI's, reports.
    - **A corpus test, `max-regex-length.prettier.test.ts`, runs the rule and
      Prettier over the same regexes**, with the kit's own Prettier config:
      - contexts, each a regex or a regex's string in one position, swept from
        36 to 90 columns long;
      - each linted as Prettier formats it, where the rule must report exactly
        the regexes Prettier leaves past 80;
      - and as written on one line, joined back onto one line at its formatted
        indent, with a hanging indent eight columns deeper, and with four-space
        indents, where it must never report one Prettier fits.
      - The contexts cover assignments, several declarators, `return`, `throw`,
        `export`, arrows, keys of each width, computed and quoted keys, the
        `&&`, `||`, `??`, `+`, `*` and `in` operators and their chains,
        parenthesized binaries and sequences, ternaries, calls, member chains,
        arrays, spreads, templates and `String.raw`, comments, type assertions,
        class fields and parameter properties, defaults, `case`, `for … of`,
        enums, JSX, `RegExp` calls, named pieces, `*Pattern` keys, and
        unformatted spacing such as `! /re/`.
      - "Exactly" holds for the corpus's contexts; a position it lacks can still
        be off by a level, which a new context there shows.
      - It leaves out a sequence's last item before a member, such as
        `(a, /re/).source`, which Prettier 3.10.1 prints at column 0.
      - [#87]'s fourth-round measure fixes, a key's `:` kept with its value and
        a type assertion's `>` as a break point, each have a context.
    - **Rejected: modeling Prettier's layout exactly,** a second Prettier inside
      the rule, which drifts with every Prettier release and still can't see the
      layout of code that isn't formatted yet.
    - **Rejected: running Prettier from the rule,** since Prettier 3's `format`
      is async and an ESLint rule is synchronous.
    - **Rejected: patching the old break-point list case by case**, `=`, `+`,
      `&&` and the rest, which the corpus found wrong both ways, up to 27
      columns, before [#89].
    - **Rejected: a corpus of formatted code alone,** which can't catch a fix
      that rewrites a short regex on an unformatted line.
    - **Rejected: the end column alone,** which rewrote a 28-column regex on an
      unformatted line in a probe.
    - **Rejected: the literal's own width alone,** which misses a regex Prettier
      must leave after `=` or on a continuation line.
    - **Rejected: the line's length,** which flags a short regex on a line
      that's long for another reason, which Prettier can break elsewhere.
    - **Rejected: ESLint's UTF-16 columns,** which count an astral character
      twice.
  - Its fix rewrites the whole pattern's alternation, or one group's when it's
    most of the pattern's text, as a `new RegExp(…)` of `String.raw` pieces
    joined with `|`, keeping `.source` and `.flags`, which its tests check by
    running each fixed row.
    - The text around a group, such as `^\s*(?:` and `)`, becomes pieces
      concatenated before and after the join, which Prettier lays out one per
      line.
    - It isn't fixed when its flags aren't a literal, regexpp can't parse it, or
      its text holds what a `String.raw` template can't keep unchanged: a
      backtick, a `${`, a control character, U+2028, U+2029 or a lone surrogate.
    - Nor is it fixed inside a function, a class field or a loop, where the
      `new RegExp(…)` and its array would be built on every call; hoisting it to
      a named constant is the author's.
      - **Rejected: fixing it in place anyway,** which turns a literal V8
        compiles once into an array, a join and a constructor call each time the
        function runs.
    - Nor is it fixed where a value binding takes the name of `RegExp` or
      `String`, which the fix would write; a string or template source needs
      `String` alone.
    - An alternative still past the limit on its own line is reported on the
      next pass, without a fix.
    - **Rejected: a template with a substitution,**
      `` String.raw`^(?:${[…].join("|")})` ``, which Prettier leaves on one line
      (run with Prettier 3.10.1 on 2026-12-03).
    - **Rejected: splitting any single group's alternation,** which split
      `no-dotted-jsdoc-param`'s small `(?<tag>argument|arg|param)` group and
      left a 150-column suffix.
    - **Rejected: skipping the fix when an alternative wouldn't fit,** since the
      fix's indentation is Prettier's to settle, and the next pass reports such
      a piece exactly.
  - It parses with `@eslint-community/regexpp`, ESLint's own regex parser, so a
    `|` inside a class, group or escape isn't taken for a top-level one.
    - **Rejected: splitting on `|` by hand,** which needs a parser's worth of
      escape, class and group handling to be right.
  - It's in `recommended`, with `meta.languages` `js/js`.
- **`max-comment-length` reports a comment that runs past column 80, its `max`
  option's default, line by line** ([#134]), since Prettier wraps code but never
  a comment, and reworded comments past 80 reached review in a personal
  project's PR.
  - Each line a comment covers is measured from the line's start to where the
    comment ends on it, in code points with a tab as one, as `max-regex-length`
    counts, so a trailing comment counts too, and code after a block's end
    doesn't.
  - **It leaves alone a line no wrap can bring within the limit**: one whose
    word running past the limit would still end past it placed where the line's
    text starts, after the `//`, a block line's `*`, or a block's opening
    counted as wide as `*`, or, for a trailing comment, where it would start
    moved above its line.
    - Only the word running past the limit counts, so prose before a long URL
      that runs past the limit by itself is still reported.
    - A code span counts as one word, with anything touching it, since TSDoc
      reports `tsdoc-code-span-missing-delimiter` on a span split across lines
      (run with `@microsoft/tsdoc` 0.17.1 on 2026-12-12).
    - So a URL too long for a line of its own passes, and one that fits there is
      reported.
    - **Rejected: skipping only a line that is one word,** since `@see <url>`,
      `{@link <url> | text}` and a bullet's `- <url>` hold short words beside an
      unwrappable URL, and moving them off its line still leaves it past 80.
    - **Rejected: skipping every line holding a URL,** as `@stylistic/max-len`'s
      `ignoreUrls` does, which lets a wrappable line through.
  - **It leaves directives alone, whole:** a comment ESLint reads as inline
    config, through `SourceCode#getInlineConfigNodes()`, a `//` comment
    `long-comment-block` reads as a tool's directive, through the
    `isLineDirective` helper both rules share so they agree, and a shebang.
    - A `//` directive can't wrap, and a block opening with `global` or
      `exported` is one to ESLint, which declares globals from it.
    - TypeScript's `@ts-expect-error` and `@ts-ignore` are checked, since
      TypeScript still applies one whose reason wraps onto a second `//` line
      (run with TypeScript 6.0 on 2026-12-12).
    - **Rejected: checking a directive's `--` description,** which a `//`
      directive can't wrap either.
  - **Its fix wraps only the forms that take no judgment** ([#221]): a one-line
    `/** … */` comment of plain prose, with or without one trailing `@example`,
    into a starred block, and a `//` comment with no `//` line beside it, onto a
    second `//` line. Every other comment is reported without a fix, since
    rewrapping a multi-line block's bullets, indents and tags takes judgment.
    - In okf-tools it clears 98 of the 137 errors the rule reports; 38 of the 39
      left are lines in multi-line blocks, and one has an `@example` too wide
      for its own line (run on its `main` at `aa1988e` on 2026-12-14).
    - **It leaves anything a break could change the meaning of**, such as a
      `{@link}`, which TypeScript stops reading once it's split across lines
      (run with TypeScript 6.0 on 2026-12-14), a line that would open as a
      Markdown bullet or a tool's directive, and a comment right under a
      next-line directive, which covers one line only.
    - A `//` comment that needs three lines is left too, since
      `long-comment-block` would report the result.
    - **It also leaves a cspell directive and a type test's `$ExpectType`**,
      which each tool reads only to its line's end, so a wrap would drop words
      (cspell's `InDocSettings.ts` read on its `main` on 2026-12-14; the owner
      chose on 2026-12-15). They stay reported, unlike the directives the rule
      leaves alone, since a long list splits by hand into two directives.
      - **Rejected: adding them to `isLineDirective`'s list,** which stops the
        rule reporting them and changes `long-comment-block` too.
      - **Rejected: leaving any comment that opens like `word:word`,** which
        misses `cspell: ignore` and a directive later in the line, and keeps
        some prose from its fix.
    - **The `@example` form is fixed too** (the owner chose on 2026-12-15),
      since okf-tools had 38 of them, with a blank line above the tag, as its
      multi-line comments have.
    - It reads JavaScript alone, since no YAML or JSONC comment past 80 has been
      measured, and a lone one is often a commented-out setting.
    - Its `type` is `layout` and it's `fixable: "code"`, since it adds comment
      marks, not only whitespace.
    - **Rejected: no fix,** with the upgrade described in the docs alone, which
      leaves every repo that upgrades to wrap all its comments by hand.
    - **Rejected: rewrapping multi-line blocks,** which has to parse bullets,
      nested indents, tags and fenced code.
    - **Rejected: folding a long `//` comment into a starred block,** which puts
      two rules' jobs in one fix.
    - **Rejected: moving a trailing comment above its line,** since it may
      belong to one element of that line.
  - It's in `recommended`, with `meta.languages` `js/js`, `jsonc/x` and
    `yml/yaml`, so it reads YAML's and JSONC's comments too ([#186], as of
    2026-12-13), since Prettier wraps neither, and eslint-plugin-yml's and
    eslint-plugin-jsonc's `SourceCode` hand back comments in JavaScript's shape,
    with `getLoc` and `getInlineConfigNodes` (run with eslint-plugin-yml 3.10.0
    and eslint-plugin-jsonc 3.4.2 on 2026-12-13).
    - `recommended` still suits JavaScript alone, since the kit's other `js/js`
      rules stop ESLint on a YAML or JSON file.
    - A YAML comment comes back as a `Block` comment holding the text after its
      `#`, so the rule tells it by its first character, measures its text from
      after its `#`s, and skips YAML's own one-line directives:
      `yaml-language-server:`, a Renovate regex manager's `renovate:`,
      `zizmor:`, `prettier-ignore`, and `yamllint` with `disable` or `enable`.
    - **It leaves a pin's tag alone**: a YAML trailing comment after a value
      ending in a full 40-character commit SHA or a `sha256` digest, since
      `pinned-uses` and Renovate read the tag on that line, and every pin form
      `pinned-uses` accepts runs past 80, such as a kit action's at 88 to 92
      columns in the kit's own docs (the owner chose on 2026-12-13).
      - The test lives in the rule, not shared from `pinned-uses`, so a pin form
        `pinned-uses` adds later must be added here too.
      - **Rejected: sharing `pinned-uses`' patterns,** which waited on a rewrite
        of that rule in flight.
      - **Rejected: an `eslint-disable-next-line` above each pin,** one per pin
        in every consumer.
      - **Rejected: turning the rule off for GitHub's YAML,** which drops the
        check from the files with the most comments.
      - **Rejected: skipping a YAML trailing comment, or a one-word one,** which
        lets long trailing prose through, or misses an image pin's longer
        comment.
    - **Rejected: eslint-plugin-yml's `yml/max-len`,** a port of core `max-len`
      with the same gaps as `@stylistic/max-len` below, and a tab counted as
      four columns (read in its 3.10.0 source, `lib/index.mjs`, on 2026-12-13).
    - **Rejected: a sibling rule for YAML,** two names, pages and config entries
      for one measure.
  - `long-comment-block`'s fix keeps a `// text` line's width, so the two rules
    never trade reports; a `//text` line with no space comes out one column
    wider.
  - **Rejected: `@stylistic/max-len` with a huge `code` and `comments: 80`,**
    whose `comments` limit applies only to a whole-line comment, so a trailing
    comment past 80 passes, and whose `ignoreUrls` and `ignorePattern` test the
    whole line, so no pattern can tell where a word would land (read in its
    6.0.1 source, `dist/rules/max-len.js`, on 2026-12-12).
  - **Rejected: ESLint's own `max-len`,** deprecated since ESLint 8.53.0 and
    available only until 11.0.0, with the same gaps.
  - **Rejected: counting a wide character as two columns,** as Prettier does,
    since the kit's rules count one measure.
- **Each rule's docs are their own page, `docs/rules/<rule>.md`**, as of
  2026-12-02 ([#72]), since three rule PRs in one wave conflicted in the one
  README that held them all.
  - The README keeps one row per rule in its rules table, linking the page, so a
    new rule adds a page and a row.
  - `meta.docs.url` is `ruleDocsUrl(<rule>)`, the page on GitHub's `blob/main`,
    and a test checks each rule's URL, its page, and its README row's
    recommended and fixable cells, and that `docs/rules/` holds nothing else.
    - `blob`, since a file's `tree/main/…` URL redirects there.
    - A rule renamed or removed on `main` loses its page, so an older version's
      link to it 404s; accepted, since a rename is already a breaking change
      that sends its users to the changelog.
  - The package ships `docs/`, so the README's relative links resolve in
    `node_modules`; a docs-only edit to a rule now changes what it ships, as a
    README edit already did.
  - **Rejected: keeping every rule in the README and merging siblings in
    order**, which repeats the conflicts with every wave of rules.
  - **Rejected: generating the rules table from each rule's `meta`**, a docs
    build step to save one line per rule.
  - **Rejected: a URL pinned to the release tag**, such as `blob/<tag>/…`: the
    tags hold a `/` and an `@`, and the workspace's own version has no tag.
  - **Rejected: a URL string in each rule**, six copies of the base to change on
    the next move.

## Why

- A rule ID names where the rule comes from, and `jj-kit` traces it to this repo
  from a CI log or an editor's problem list.
- One published rule ends the drift between copies, and the named exports keep
  the rule usable under a repo's own namespace.
- Loading the source keeps jj-kit's lint on the code under review, so a rule bug
  shows in the PR that adds it.

## Consequences

- A repo that adopts the plugin renames every `eslint-disable` comment naming
  `local/no-dotted-jsdoc-param` to `jj-kit/no-dotted-jsdoc-param`.
- `jj-kit-eslint-config` ([#10]) depends on the plugin, turns `recommended` on
  for TypeScript, with `long-comment-block`'s `partitionPattern` set so a test's
  phases stay apart, `no-blank-line-in-import-group` on with its `sort-imports`
  options, `lines-around-comment` on in place of stylistic's,
  `multi-key-item-spacing` on for every YAML file, `emoji-job-step-names` and
  `pinned-uses` on for GitHub's YAML, and `table-test-description` and
  `test-phase-comments` on for the files its `vitest` option names.
- A repo already on `recommended` gets `header-comment-spacing`'s new reports,
  which `--fix` clears, and any from `no-first-only-replace` and
  `prefer-object-param`, changed by hand.

## Links

- [#9], the issue that built it.
- [#10], the ESLint config that wires it in.
- [#44], which added `multi-key-item-spacing` and `emoji-job-step-names`.
- [#56], which let a comment sit inside an import group.
- [#59], the issue that added `no-blank-line-in-import-group`.
- [#62], the issue that added `long-comment-block`.
- [#65], which checked its optional peer in a packed pnpm install.
- [#72], which gave each rule its own docs page.
- [#71], which added `max-regex-length` and its runtime dependency.
- [#81], which ended a run at a `//` TypeScript directive whose name runs on.
- [#83], which read a block's TypeScript directive from its last line and added
  the other linters' block directives.
- [#86], which made `max-regex-length` read a named piece.
- [#89], which checks `max-regex-length`'s measure against Prettier.
- [#94], which ended a run at Deno's type pragmas.
- [#109], which ended a run at JSX pragmas, which a fold turns on.
- [#123], which added `lines-around-comment`.
- [#216], which added `header-comment-spacing`.
- [#217], which extended it to re-exports, declarations and `//` pragmas.
- [#221], which gave `max-comment-length` its fix.
- [#256], which added `no-first-only-replace`.
- [#274], which added `test-phase-comments`.
- [#275], which added `table-test-description`.
- [#277], which added `prefer-object-param`.
- [#1], the roadmap.

[^eslint-plugin-meta]:
    The docs say a plugin's namespace lets `defineConfig()` find it even when a
    user registers it under a different key; jj-kit installs
    `@eslint/config-helpers` 0.7.0, whose `normalizePluginConfig` does the
    renaming.

[^eslint-plugin-configs]:
    The docs' example `recommended` config sets `plugins`, `rules` and
    `languageOptions` but no `files`, and its user-side example puts `files`
    beside `extends` in the user's own config.

[^codeql-incomplete-sanitization]:
    Read in the query's source on `main` on 2026-12-28: `metachar()` lists the
    17 characters, and the same clause names the path steps, the URL escapes and
    what it leaves alone.

[^unicode-emoji]:
    UTS 51 defines `RGI_Emoji` as the emoji, and emoji sequences, recommended
    for general interchange; ECMAScript's `v` flag exposes it as a property of
    strings.

[^yaml-chomping]:
    With the keep indicator, `+`, the final line break and any trailing empty
    lines are part of a block scalar's content, up to a trail comment indented
    less than the content; empty lines after that comment aren't (checked with
    yaml-eslint-parser 2.1.0 on 2026-11-30).

[^eslint-configure-plugins]:
    The docs register `eslint-plugin-jsdoc` under the key `jsd`, so its rules
    take that prefix.

[^oxlint-ignore-comments]:
    The docs show `/* oxlint-disable */` and say oxlint also reads the `eslint-`
    forms, for compatibility (read on 2026-12-10).

[^deno-lint-ignore-directives]:
    `parse_line_ignore_directives` passes `allow_block_comment` as `true`, for
    JSX children such as `{/* deno-lint-ignore … */}`, and
    `parse_file_ignore_directives` passes `false` (read on `main` on
    2026-12-10).

[^deno-graph-type-pragmas]:
    `find_ts_types`, `find_ts_self_types` and `find_deno_types` anchor each
    pattern with `(?i)^\s*`, and `src/ast/mod.rs`'s `analyze_ts_or_deno_types`
    and `analyze_ts_self_types` pick the comments; deno_graph 0.111.1, tagged at
    `c8786dc`, is the version Deno v2.9.9's `Cargo.toml` pins (read on
    2026-12-10).

[^deno-graph-jsx-pragmas]:
    `analysis.rs`'s `JSX_IMPORT_SOURCE_RE` is
    `(?i)^[\s*]*@jsxImportSource\s+(\S+)`, with the same for
    `@jsxImportSourceTypes`, and `src/ast/mod.rs`'s `analyze_jsx_import_source`
    skips a comment whose kind isn't `CommentKind::Block` and a file that isn't
    JSX or TSX (read on 2026-12-10).

[^swc-jsx-directives]:
    `JsxDirectives::from_comments` skips a comment whose kind isn't
    `CommentKind::Block`, trims each line and one leading `*`, and reads only a
    line that starts with `@jsx`, as pairs of words (read on `main` on
    2026-12-10; the version Deno v2.9.9 pins is unchecked).

[^tslint-rule-flags]: TSLint is deprecated; the page was read on 2026-12-10.

[^biome-suppressions]:
    Every JavaScript example on the page uses `//` (read on 2026-12-10).

[#1]: https://github.com/jjloneman/jj-kit/issues/1
[#9]: https://github.com/jjloneman/jj-kit/issues/9
[#10]: https://github.com/jjloneman/jj-kit/issues/10
[#44]: https://github.com/jjloneman/jj-kit/issues/44
[#45]: https://github.com/jjloneman/jj-kit/issues/45
[#56]: https://github.com/jjloneman/jj-kit/issues/56
[#59]: https://github.com/jjloneman/jj-kit/issues/59
[#62]: https://github.com/jjloneman/jj-kit/issues/62
[#65]: https://github.com/jjloneman/jj-kit/issues/65
[#69]: https://github.com/jjloneman/jj-kit/issues/69
[#71]: https://github.com/jjloneman/jj-kit/issues/71
[#72]: https://github.com/jjloneman/jj-kit/issues/72
[#81]: https://github.com/jjloneman/jj-kit/issues/81
[#83]: https://github.com/jjloneman/jj-kit/issues/83
[#86]: https://github.com/jjloneman/jj-kit/issues/86
[#87]: https://github.com/jjloneman/jj-kit/pull/87
[#89]: https://github.com/jjloneman/jj-kit/issues/89
[#94]: https://github.com/jjloneman/jj-kit/issues/94
[#101]: https://github.com/jjloneman/jj-kit/issues/101
[#109]: https://github.com/jjloneman/jj-kit/issues/109
[#123]: https://github.com/jjloneman/jj-kit/issues/123
[#134]: https://github.com/jjloneman/jj-kit/issues/134
[#175]: https://github.com/jjloneman/jj-kit/issues/175
[#186]: https://github.com/jjloneman/jj-kit/issues/186
[#216]: https://github.com/jjloneman/jj-kit/issues/216
[#217]: https://github.com/jjloneman/jj-kit/issues/217
[#221]: https://github.com/jjloneman/jj-kit/issues/221
[#256]: https://github.com/jjloneman/jj-kit/issues/256
[#274]: https://github.com/jjloneman/jj-kit/issues/274
[#275]: https://github.com/jjloneman/jj-kit/issues/275
[#277]: https://github.com/jjloneman/jj-kit/issues/277
[#319]: https://github.com/jjloneman/jj-kit/issues/319
[#328]: https://github.com/jjloneman/jj-kit/issues/328
