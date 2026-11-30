---
type: Decision
title: How the ESLint plugin is shaped
description:
  "`jj-kit-eslint-plugin` registers its rules under the `jj-kit` namespace, set
  as `meta.namespace` too, exports the plugin as its default and each rule by
  name, turns on in `recommended` only the rules whose `meta.docs.recommended`
  is `true`, and is loaded from source through its workspace `exports`; its YAML
  rules, `pinned-uses`, `multi-key-item-spacing` and `emoji-job-step-names`,
  stay out of `recommended`."
tags:
  - dogfooding
  - eslint
  - github-actions
  - jj-kit-eslint-config
  - jj-kit-eslint-plugin
  - naming
  - peer-dependencies
  - yaml
sources:
  - id: eslint-plugin-meta
    resource: https://eslint.org/docs/latest/extend/plugins#meta-data-in-plugins
    title: "ESLint docs, Create Plugins: Meta Data in Plugins"
  - id: eslint-plugin-configs
    resource: https://eslint.org/docs/latest/extend/plugins#configs-in-plugins
    title: "ESLint docs, Create Plugins: Configs in Plugins"
  - id: eslint-configure-plugins
    resource: https://eslint.org/docs/latest/use/configure/plugins#use-plugin-rules
    title: "ESLint docs, Configure Plugins: Use Plugin Rules"
  - id: unicode-emoji
    resource: https://www.unicode.org/reports/tr51/
    title: "Unicode Technical Standard #51, Unicode Emoji"
  - id: yaml-chomping
    resource: https://yaml.org/spec/1.2.2/#8112-block-chomping-indicator
    title: YAML 1.2.2, Block Chomping Indicator
status: draft
generated: { by: claude-code/claude-opus-5-5, at: 2026-11-30T23:52:46Z }
verified: { by: human:jjloneman, at: 2026-11-30T08:24:03Z }
---

# How the ESLint plugin is shaped

- The owner's repos each carried a copy of the same `no-dotted-jsdoc-param`
  rule, registered as `local/`, in diverging versions.
- Publishing it needs a rule ID prefix, an export shape, and a way for jj-kit to
  lint itself with the code under review.

## Decision

- **As of 2026-11-28,** from `packages/eslint-plugin/`, as [#9] built it.
- **The namespace is `jj-kit`**, so the rule is `jj-kit/no-dotted-jsdoc-param`.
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
    - The rule's `meta.languages` is `js/js`, so a repo that turns it on for a
      file a language plugin parses, such as Markdown, whose source has no
      JavaScript comments, gets a config error from ESLint naming the rule,
      rather than the rule crashing (read in ESLint 10.15.0's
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
- **`eslint` `^10.2.0` is a peer dependency, and the package has no runtime
  dependencies.**
  - 10.2.0 is the first release whose `lib/config/config.js` checks a rule's
    `meta.languages` (read at each tag from 10.0.0 to 10.5.0); before it, the
    rule turned on for a Markdown file would crash rather than stop with a
    config error.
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
    and an alias is reported, since the rule can't follow it.
  - Only a `jobs` mapping's values are jobs, so a `name` in a `jobs` list isn't
    checked.
  - It isn't fixable, since it can't pick the emoji.
- **The rule reads fenced code blocks as TSDoc's own parser does**, checked
  against `@microsoft/tsdoc` 0.17.1 on 2026-11-28, since it lints TSDoc
  comments.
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
- **`no-dotted-jsdoc-param` is not fixable**, as every copy before it was:
  moving the text means finding the matching property, deleting rather than
  moving it when the type is imported, and re-wrapping prose.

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
  for TypeScript, `multi-key-item-spacing` on for every YAML file, and
  `emoji-job-step-names` and `pinned-uses` on for GitHub's YAML.

## Links

- [#9], the issue that built it.
- [#10], the ESLint config that wires it in.
- [#44], which added `multi-key-item-spacing` and `emoji-job-step-names`.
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

[#1]: https://github.com/jjloneman/jj-kit/issues/1
[#9]: https://github.com/jjloneman/jj-kit/issues/9
[#10]: https://github.com/jjloneman/jj-kit/issues/10
[#44]: https://github.com/jjloneman/jj-kit/issues/44
[#45]: https://github.com/jjloneman/jj-kit/issues/45
