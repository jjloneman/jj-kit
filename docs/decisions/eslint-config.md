---
type: Decision
title: "What the shared ESLint config holds"
description:
  "`jj-kit-eslint-config` exports `createConfig(options)`, the config every copy
  shared plus the owner's later rules, `package.json` in `name`, `version`,
  `description` order, `jj-kit/header-comment-spacing`,
  `jj-kit/lines-around-comment`, `jj-kit/long-comment-block`,
  `jj-kit/max-comment-length`, `jj-kit/max-regex-length`,
  `jj-kit/no-blank-line-in-import-group`, `jj-kit/no-first-only-replace`,
  `jj-kit/prefer-object-param` and core `func-style` for TypeScript,
  `jj-kit/max-comment-length` for YAML and JSONC too,
  `jj-kit/multi-key-item-spacing` for every YAML file, and
  `jj-kit/emoji-job-step-names` and `jj-kit/pinned-uses` for GitHub's YAML, and
  `jj-kit/table-test-description`, `jj-kit/test-phase-comments` and
  `vitest/require-top-level-describe` for test files; jj-kit lints with its
  source and the plugin's through workspace `exports` that `publishConfig` swaps
  for `dist/`."
tags:
  - comments
  - eslint
  - formatting
  - imports
  - jj-kit-eslint-config
  - package-json
  - peer-dependencies
  - regex
  - typescript
  - yaml
sources:
  - id: github-reuse-workflows
    resource: https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows
    title: GitHub docs, Reuse workflows
  - id: import-group-comments
    resource: https://perfectionist.dev/rules/sort-imports
    title: eslint-plugin-perfectionist docs, sort-imports
  - id: jsonc-sort-keys
    resource: https://ota-meshi.github.io/eslint-plugin-jsonc/rules/sort-keys.html
    title: eslint-plugin-jsonc docs, jsonc/sort-keys
  - id: multiline-comment-style
    resource: https://eslint.style/rules/multiline-comment-style
    title: ESLint Stylistic docs, multiline-comment-style
  - id: pnpm-publishconfig
    resource: https://pnpm.io/package_json#publishconfig
    title: pnpm docs, package.json publishConfig
  - id: tseslint-project-service
    resource: https://typescript-eslint.io/packages/parser#projectservice
    title: typescript-eslint docs, Parser projectService
  - id: tseslint-type-side-effects
    resource: https://typescript-eslint.io/rules/no-import-type-side-effects
    title: typescript-eslint docs, no-import-type-side-effects
status: stable
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-30T19:25:44Z" }
verified:
  - { by: "human:jjloneman", at: "2026-12-15T01:59:26Z" }
  - { by: "human:jjloneman", at: "2026-12-25T08:31:34Z" }
  - { by: "human:jjloneman", at: "2026-12-25T09:28:55Z" }
  - { by: "human:jjloneman", at: "2026-12-25T17:48:12Z" }
  - { by: "human:jjloneman", at: "2026-12-28T01:36:33Z" }
  - { by: "human:jjloneman", at: "2026-12-28T14:47:32Z" }
  - { by: "human:jjloneman", at: "2026-12-30T20:24:24Z" }
---

# What the shared ESLint config holds

- The owner's repos each copied okf-tools' `eslint.config.ts`, and jj-kit ran on
  a copy too, headed with the issue that would replace it.
- `jj-kit-eslint-config` replaces the copies with one package ([#10]).

## Decision

- **As of 2026-11-28, the package exports `createConfig(options)`**, which
  returns a flattened `Linter.Config[]`, and its `KitEslintOptions` type.
  - A repo passes it to `eslint/config`'s `defineConfig` with its own config
    objects after it, which win by order.
  - **Rejected: `defineConfig`**, which the issue first named to match
    `eslint/config`, since a consumer calls both in the same file and would
    alias one; `createConfig` matches `jj-kit-prettier-config`'s
    `createZshConfig` (the owner chose on 2026-11-28).
  - **Rejected: a default export**, which every consumer renames anyway.
- **The plugins the TypeScript rules come from are registered for every file**,
  in a `jj-kit-eslint-config/plugins` object with no `files`:
  `@typescript-eslint`, `@stylistic`, `tsdoc`, `perfectionist` and `jj-kit`
  ([#82], chosen in its run, which the owner delegated).
  - A repo's later config object can then turn their rules on for a glob that
    also reaches a `.mjs` file; with the plugins registered in the TypeScript
    object alone, such a rule stopped ESLint 10.15.0 with "Could not find
    plugin" there, though a rule set to `"off"` never did (run on 2026-12-03).
  - It registers the same objects the TypeScript object does, so ESLint never
    sees two under one key, and it turns no rule on, so the files each rule runs
    on stay the same; `--print-config` lists the plugins for every file.
  - Still out of reach: a `.json` or `.yaml` file, where ESLint refuses the
    kit's own JavaScript rules by their `meta.languages` and names them; the
    other plugins' rules run there, so one that reads JavaScript finds nothing,
    but one that reads lines, such as `@stylistic/no-trailing-spaces`, reports
    and fixes JSON and YAML too (run on 2026-12-03).
  - Also out of reach: a typed `@typescript-eslint` rule on a file outside the
    project service, which stops on typescript-eslint's "requires type
    information".
  - A repo that registers its own copy of one of them now gets "Cannot redefine
    plugin" on every file, not only on TypeScript.
  - **Rejected: a per-glob `createConfig` option for import options** in place
    of registering the plugins, which narrows only those two rules' globs, so
    any other plugin rule still stops ESLint; [#91] adds one beside it, for its
    merge over the repo's `sortImports` (see `sortImportsOverrides` below).
  - **Rejected: registering them for JavaScript and TypeScript globs only**,
    which brings back "Could not find plugin" on a `.json` file in place of the
    language error naming the rule, and keeps perfectionist off a `.vue` or
    `.svelte` file a repo lints.
  - **Rejected: registering `vitest`, `jsonc` and `yml` too**, whose rules read
    test files, JSON and YAML, the files the kit already registers them for.
- **It holds the copy's rules, plus the ones the owner deferred to it:**
  - typed TypeScript, perfectionist, `tsdoc/syntax` and the plugin's
    `recommended`, with the copy's comments on why each rule is on;
  - booleans named as questions, with destructured booleans exempt through a
    `types: ["boolean"]` twin of each destructured entry, since an entry with
    `types` outranks one without;
  - `no-unused-vars` with `^_` ignore patterns, on for every TypeScript file;
  - a blank line before a comment unless it's first in its block, and
    `@stylistic/padding-line-between-statements` around a loop, an `if`, a
    `switch`, a `try` and a statement that wraps, and above a `return`, first
    turned on with `@stylistic/eslint-plugin` 6.0.1, around a call that wraps;
    - **Rejected: core ESLint's `padding-line-between-statements`**, deprecated
      since ESLint 8.53 in favor of `@stylistic`'s.
    - **As of 2026-12-25, the rule pads more than a call that wraps** ([#273]),
      which was all it covered before, so a repo passed lint with no blank line
      around an `if` or above a `return`.
      - Above and below: `do`, `for`, `if`, `switch`, `try` and `while`, and a
        call or an assignment (`multiline-expression`), a `const`, a `let` or a
        `using` that wraps; above only: `return`.
      - `do` is listed beside `while`, since the rule's `while` matches only a
        statement whose first token is `while` (read in
        `@stylistic/eslint-plugin` 6.1.0's source, and run on 2026-12-25).
      - **A one-line declaration stays grouped with its neighbors**; one that
        wraps is now spaced, which changes what this record held before.
      - **An exported `const`, `let` or `using` that wraps, and an
        `export default` of a value that wraps, are padded too**, through the
        rule's selector form,
        `ExportNamedDeclaration:has(> VariableDeclaration)` and
        `ExportDefaultDeclaration:has(> :expression)`, each with
        `lineMode: "multiline"` (the owner chose on 2026-12-25).
        - Each opens with `export`, so the rule's `multiline-const` and its like
          never match it, and a wrapped constant would be spaced only when it
          isn't exported.
        - A test pins that each selector reports, since a selector spelled
          exactly `:statement` replaces the rule's own listener of that name and
          turns the whole rule off (run on 6.1.0 on 2026-12-25).
        - Known limit: a wrapped `declare const` is padded only when it's
          exported, since the rule's `const` doesn't match a statement that
          opens with `declare` (run on 2026-12-25).
        - Known limit: an `export default` of JSX that wraps isn't padded, since
          JSX isn't an expression to the selector's `:expression`, and neither
          is a wrapped `export = { … }` (run on 2026-12-25; the owner chose to
          name both here over widening the selectors).
        - **Rejected: the keyword list alone**, which a personal project already
          ran, but which passes a wrapped `export const` right against another
          statement.
        - **Rejected: every statement that wraps, except imports**, the closest
          to the owner's wording: run on 2026-12-25, it asked for a blank line
          between a function's overload signatures and its body, the fix left
          `perfectionist/sort-modules` reporting, and ESLint warned of circular
          fixes; it also splits a block of re-exports wherever one wraps.
        - **Rejected: `multiline-export`**, which matches an exported function
          after its overload signatures too, so it asked for a blank line
          between them, the fix left `perfectionist/sort-modules` reporting, and
          ESLint warned of circular fixes (run on 2026-12-25).
      - **Functions, classes and types stay out**: the blank line above each
        one's doc comment already spaces them, and `function`, `class`,
        `multiline-type`, `interface` and `enum` each added no report in jj-kit
        (run on 2026-12-25).
      - **Rejected: `block-like`**, in place of the named keywords, which also
        matches a function and an immediately invoked function, and added 5
        reports in jj-kit, 274 against 269 (run on 2026-12-25, before [#295]
        merged).
      - **Rejected: `with`**, which the typecheck already rejects (errors 1101
        and 2410 on TypeScript 6.0.3, run on 2026-12-25), and `multiline-var`,
        since `no-var` reports every `var`.
      - **Rejected: `throw`**, which seldom wraps, added no report in jj-kit,
        and would need the selector form.
      - **Rejected: a rule of the kit's own**, since stylistic's does all of it,
        the fix included.
      - It stays in the TypeScript block, so a JavaScript file isn't padded.
      - Its fix puts the blank line above a comment that sits between the two
        statements, where `jj-kit/lines-around-comment` wants it; when both
        rules report one gap, one `eslint --fix` leaves two blank lines, which
        Prettier folds into one (run on 2026-12-25).
      - Over jj-kit it reported 274 times in 86 files, and after `eslint --fix`
        Prettier changed no file and no report was left (run on 2026-12-25, on
        ESLint 10.17.0 and Prettier 3.10.3).
      - **A statement Prettier wraps after ESLint ran isn't padded until the
        next `eslint --fix`**, as was already true of a call, so `pnpm check`
        and the pre-commit hook run ESLint's fix and Prettier twice, as
        [Why git hooks ship as a package](git-hooks-package.md) says ([#300]).
    - **The blank line above a comment is `jj-kit-eslint-plugin`'s
      `jj-kit/lines-around-comment`**, on the options
      `@stylistic/lines-around-comment` had, in its place ([#123], the owner
      chose on 2026-12-10).
      - It runs stylistic's rule inside it and drops its report on a comment
        that opens a value or a list, right under `=`, `(`, `{`, `<`, an
        operator or the like, where Prettier 3.10.1 deletes the blank line (a
        probe of 60 positions, run on 2026-12-10);
        [How the ESLint plugin is shaped](eslint-plugin.md) lists the tokens.
      - Before it, `pnpm format` and `pnpm lint` never agreed on such a comment,
        such as a doc comment above a union's first member, right after a type
        alias's `=`, and a comment before a call's first argument had to move
        above the call.
      - Stylistic's options can't say where a comment sits: `ignorePattern`
        tests the comment's text, and `allowTypeStart` covers only a `{ … }`
        type literal, read in its `dist/rules/lines-around-comment.js`.
      - A repo's own `@stylistic/lines-around-comment` directive or override no
        longer reaches the check, and names `jj-kit/lines-around-comment`
        instead.
      - **Rejected: exempting only a type alias's `=`**, the issue's own case,
        which leaves every other opener fighting Prettier.
      - **Rejected: swapping the wrapped rule into the `@stylistic` object the
        config registers**, which keeps the rule's ID but runs changed behavior
        under stylistic's name, where its docs don't describe it.
      - **Rejected: a plugin of the config's own**, which adds a second kit
        namespace beside `jj-kit`.
      - **Rejected: dropping `lines-around-comment`**, which leaves the
        convention unenforced everywhere for a few positions.
      - **Rejected: turning it off for config files**, where a comment before a
        call's first argument is commonest, which hides the convention where a
        copied config most needs it (the owner chose on 2026-11-28).
    - **A comment between two imports of one group takes the blank line above it
      too**, through `perfectionist/sort-imports`' `newlinesInside: "ignore"`
      ([#56], chosen in its run, which the owner delegated); with its default
      `0`, perfectionist 5.14.0 counts that blank line as extra spacing inside
      the group, and `eslint --fix` loops between the two
      rules[^import-group-comments].
      - Order, group order and the blank line between groups are still checked;
        a blank line inside a group with no comment under it, such as one a
        re-sort by `--fix` leaves behind, is reported and deleted by
        `jj-kit/no-blank-line-in-import-group` ([#59]), which takes the same
        options as `sort-imports` through one merged object (see
        [How the ESLint plugin is shaped](eslint-plugin.md)).
      - A comment alone between two groups, with a blank line on each side,
        still fails, since only one blank line may separate groups; it belongs
        to the group under it.
      - **A repo changes both rules' options through one `createConfig` option,
        `sortImports`** ([#69]), since on different options the two disagree on
        where a group ends and `--fix` loops between them.
        - It's merged key by key over the kit's `newlinesInside: "ignore"`,
          `order: "asc"` and `type: "alphabetical"`, so `{ groups }` alone keeps
          `"ignore"`; a key set to `undefined` is dropped first, since
          perfectionist 5.14.0 throws on several keys set to `undefined`, such
          as `type`, `order` and `groups` (run on 2026-12-02).
        - It's typed as one element of perfectionist's own exported
          `SortImportsOptions`, so a misspelled key written in the call fails
          the typecheck; one in a separate variable is left to ESLint's schema
          check, as TypeScript checks extra keys only on an object literal.
        - **Rejected: exporting the options for a repo to spread into both
          rules**, which leaves the pairing to each repo, the failure it fixes.
        - **Rejected: replacing the kit's options with the repo's whole
          object**, since `{ groups }` alone would drop
          `newlinesInside: "ignore"` and bring back the `lines-around-comment`
          loop above.
        - **Rejected: typing it `Record<string, unknown>`**, which defers a
          misspelled key to ESLint's schema check at lint time.
      - **A later config object changes both rules for some files through one
        exported helper, `sortImportsRules(overrides)`** ([#79], chosen in its
        run, which the owner delegated), which returns both rules' entries, each
        `["error", <options>]`, merged by the same function as `sortImports`.
        - It merges over the kit's defaults, not the repo's `sortImports`, which
          it can't see; the README shows one constant spread into both.
        - Its `files` may reach any JavaScript file, or TypeScript file the kit
          lints, since the plugins are registered for every file ([#82]), but
          not a `.json` or `.yaml` file: ESLint refuses
          `jj-kit/no-blank-line-in-import-group` there, as the rule declares
          `meta.languages: ["js/js"]` (run on 2026-12-03).
        - It sets `"error"`, the kit's severity; a repo that warns sets the
          severity alone after it, which keeps its options (run on 2026-12-02).
        - `createConfig` builds its own two entries with it too, so the rule
          names and severity can't drift apart.
        - **Rejected: a severity parameter**, since a severity alone after it
          already keeps the options.
        - **Rejected: returning the whole config object, `files` included**,
          which could narrow the globs to TypeScript only by knowing `tsx`, an
          option of `createConfig` it can't see; `sortImportsOverrides`, below,
          narrows them from inside `createConfig`.
      - **For TypeScript files, a repo sets import options per glob through a
        `createConfig` option, `sortImportsOverrides: [{ files, options }]`**
        ([#91], chosen in its run, which the owner delegated).
        - Each entry's `options` are merged key by key over the repo's
          `sortImports`, which is merged over the kit's defaults, by the same
          function, and both rules take the result through `sortImportsRules`,
          so a repo no longer spreads its `sortImports` in by hand.
        - A key set to `undefined` in a layer keeps the value beneath it, the
          repo's for an entry, since the layers are merged with `undefined`
          dropped from each, not spread over one another first.
        - The merge is shallow: an entry restates a key whole and can't unset
          one of `sortImports`' keys, and perfectionist 5.14.0 throws at lint
          time on keys it checks together left apart, such as `customGroups` and
          `groups` (run on 2026-12-10).
        - Each glob is narrowed to the kit's TypeScript files, `.tsx` too with
          `tsx`, by pairing it with each extension's glob, as
          `sortModulesMainLast` does, though without its JavaScript globs, so a
          `.json` or `.yaml` file under `scripts/*` no longer stops ESLint, and
          a `.mjs` file keeps the rules off, as the kit leaves them (run on
          2026-12-10).
        - One config object per entry, in order, named
          `jj-kit-eslint-config/sort-imports-overrides/<index>` so ESLint's
          errors name the entry; a file two entries reach takes the later one's
          options whole, and an entry with no globs adds nothing.
        - **`sortImportsRules` stays beside it**, for an object a repo writes
          itself, such as one that turns both rules on for a `.mjs` script.
          - **Rejected: replacing the helper with the option**, which drops the
            one way to set both rules for a JavaScript file in one object; as of
            2026-12-10 the package was unpublished, so it would have cost no
            major then.
        - **Rejected: leaving it to the helper**, where each repo spreads its
          `sortImports` in by hand, and a glob that reaches a `.json` file stops
          ESLint.
        - **Rejected: an object keyed by glob**, whose keys perfectionist's
          `sort-objects` reorders in `eslint.config.ts`, changing which entry
          wins, and whose entry can't name several globs.
        - **Rejected: narrowing to JavaScript too**, which would turn both rules
          on for a `.mjs` file whose imports the kit doesn't sort, so an
          override would add rules.
        - **Rejected: ANDing an entry's negated globs into each pair, or
          throwing on one**, which would read `files` unlike ESLint's own and
          `sortModulesMainLast`'s, where each pattern is OR'd, so a `!` pattern
          matches every other file; the README says to write positive globs.
      - **Rejected: `partitionByComment`**, which starts a new sort partition at
        each comment, so a mis-sorted pair across one passes, and so does a
        local import above the external group.
      - **Rejected: `partitionByNewLine`**, which perfectionist allows only with
        `newlinesBetween: "ignore"`, so the blank line between groups would go
        unchecked.
      - **Rejected: an exemption in `lines-around-comment`**, which
        `@stylistic/eslint-plugin` 6.0.1 lacks: besides the `before…` and
        `after…` switches, its options are the `allow…Start` and `allow…End`
        positions, `ignorePattern` on the comment's text,
        `applyDefaultIgnorePatterns` and `afterHashbangComment`.
        - `jj-kit/lines-around-comment` ([#123]) now drops its report where
          Prettier deletes the blank line, but Prettier keeps one between two
          imports, so a comment there still takes it.
      - **Rejected: `settings.perfectionist.newlinesInside`**, which reaches
        every perfectionist rule that takes the option, such as `sort-modules`
        and `sort-exports`, not only imports.
      - **Rejected: keeping the clash** and documenting a comment above the
        group, which every consumer would hit with no doc of jj-kit's in sight.
  - **A comment of three lines or more is a starred `/* … */` block**, never
    stacked `//` lines, through `jj-kit-eslint-plugin`'s
    `jj-kit/long-comment-block` ([#62], chosen in its run, which the owner
    delegated); [How the ESLint plugin is shaped](eslint-plugin.md) records how
    it reads and fixes.
    - The config sets its `partitionPattern` to the plugin's `PHASE_PATTERN`
      ([#274]), which matches a line that opens with a phase, or several joined,
      then the line's end, a colon or a dash, so each phase of a test stays its
      own `//` comment and a phase that wraps to three lines is a block like any
      other.
      - What follows the name keeps a prose line that opens with "When" from
        splitting a comment, which a bare `\b` would do in every source file.
      - **Rejected: the first pattern, `^\s*(?:Given|When|Then) - `**, whose
        `--fix` folded three comment lines into a block when the last two were
        each an `And`, a joined phase or a bare one.
      - A prose line that opens with a label, such as `// Setup: open it.`,
        splits a run too, in any TypeScript file, so three such lines stay `//`;
        no comment in 2,721 files of the owner's repos did (run on 2026-12-25).
      - **Rejected: setting the partition for test files alone**, which needs a
        block per test glob a repo uses, when the pattern already tells a phase
        from prose.
    - Two-line `//` comments stay allowed: 90 of them, besides stacked test
      phases, were in the repo when it was added, and a block would double each
      one's height.
    - Whether the block opens with a sentence and then bullets is left to
      review; no rule can judge prose.
    - **Rejected: `@stylistic/multiline-comment-style` with `starred-block`**,
      which reports from two lines, with no threshold option, and merges a
      test's stacked Given, When and Then into one
      block[^multiline-comment-style].
    - **Rejected: accepting its two-line threshold and making a test's phases
      one block**, which rewrites every short comment and the testing convention
      to suit a tool.
    - **Rejected: wrapping stylistic's rule and dropping its two-line reports**,
      which leans on its message IDs and report ranges staying put, and still
      can't split a run at a phase.
    - **Rejected: a docs-only rule**, which is what let a review rewrite a
      comment as stacked `//` lines with bullets in [#60].
  - **A file's header comment takes a blank line before its first import,
    re-export or declaration**, through `jj-kit-eslint-plugin`'s
    `jj-kit/header-comment-spacing`, on through the plugin's `recommended`
    ([#216], which asked for it, and [#217], which added re-exports,
    declarations and `//` pragmas), since `perfectionist/sort-imports`,
    `sort-exports` and `sort-modules` move the comments right above a statement
    with it; [How the ESLint plugin is shaped](eslint-plugin.md) records how it
    reads and fixes.
    - **Rejected: `@stylistic/lines-around-comment`'s `afterBlockComment`**,
      which wants a blank line under every block comment, a doc comment above a
      function included.
    - **Rejected: `sort-imports`' `partitionByComment`**, which would let any
      comment split the sort, as above.
  - **A regex ends within 80 columns**, through `jj-kit-eslint-plugin`'s
    `jj-kit/max-regex-length`, on through the plugin's `recommended` ([#71],
    chosen in its run, which the owner delegated), whose fix splits a long
    alternation into `String.raw` pieces and leaves naming them to the author;
    [How the ESLint plugin is shaped](eslint-plugin.md) records how it reads and
    fixes.
    - AGENTS.md states the shape it points to: doc-commented `String.raw`
      pieces, joined in a `new RegExp(…)`.
    - **Rejected: `@stylistic/max-len` with `ignoreRegExpLiterals: false`,**
      which can't fix a line, and flags every long URL and string the repo keeps
      long on purpose.
    - **Rejected: a shared runtime helper in a published kit package,** such as
      `long-comment-block`'s `opensWithAny`, which gives a consumer a runtime
      dependency for a few lines, when AGENTS.md can document the shape.
    - **Rejected: a regex-composition library,** a runtime dependency for what
      `String.raw` and `join` already do.
  - **A `.replace` with a string pattern doesn't miss matches**, through
    `jj-kit-eslint-plugin`'s `jj-kit/no-first-only-replace`, on through the
    plugin's `recommended` ([#256]);
    [How the ESLint plugin is shaped](eslint-plugin.md) records which calls it
    reports and the rules rejected for it.
  - **A named function is a `function` declaration**, through ESLint's own
    `func-style` ([#277]), as AGENTS.md's code style states; an arrow stays for
    a callback.
    - **It passes an arrow bound to a variable with a written type**
      (`allowTypeAnnotation`), as `const onEvent: Handler = …`, since the type
      gives the arrow its parameters, which a declaration would have to repeat.
      - **Rejected: reporting those too,** which would leave one shape for every
        named function. A `let` that's assigned again, as
        `let stop: () => void = () => undefined`, can't be a declaration at all,
        and okf-tools has 15 typed arrows (counted on 2026-12-30).
    - **Rejected: `allowArrowFunctions`,** the rule's option that passes every
      arrow, so nobody would have code to change. All 42 reports in jj-kit were
      arrows, so the rule would have caught none of them (run on 2026-12-30).
    - A declaration is hoisted, so TypeScript drops what a check above it ruled
      out; one of the 42 needed the checked value bound to a new `const`.
  - **A named function takes one object over several parameters**, through
    `jj-kit-eslint-plugin`'s `jj-kit/prefer-object-param`, on through the
    plugin's `recommended` ([#277]);
    [How the ESLint plugin is shaped](eslint-plugin.md) records which functions
    it reports and the rules rejected for it.
  - **A comment ends within 80 columns**, through `jj-kit-eslint-plugin`'s
    `jj-kit/max-comment-length`, on through the plugin's `recommended` ([#134],
    chosen in its run, which the owner delegated), since Prettier never wraps a
    comment; a line no wrap could bring within 80, such as one holding a long
    URL, and a directive are left alone, and
    [How the ESLint plugin is shaped](eslint-plugin.md) records how it measures.
    - **Rejected: `@stylistic/max-len`,** which the config already registers,
      since its comment limit skips a trailing comment and its URL and pattern
      options test the whole line.
    - It's on for every YAML file and every JSON, JSONC and JSON5 file too
      ([#186], as of 2026-12-13), in the `yaml` and `json-keys` blocks, since
      Prettier wraps neither's comments; a YAML pin's trailing tag is left
      alone, so GitHub's YAML needs no exception, and plain JSON's
      `jsonc/no-comments` already reports any comment there.
      - **Rejected: off for GitHub's YAML,** which drops the check from
        workflows and `action.yml`, where most YAML comments sit.
  - **A module is imported once, its types marked inline**, as
    `import { type A, b }`, through `consistent-type-imports`' inline fix style,
    core `no-duplicate-imports` with `allowSeparateTypeImports: false`, which
    reports a separate `import type` beside a value import, and
    `no-import-type-side-effects`, which keeps an import of types alone as
    `import type { A }` (the owner chose on 2026-11-30, on [#52]);
    - `import { type A }` alone leaves an `import {}` that still loads the
      module under `verbatimModuleSyntax`[^tseslint-type-side-effects].
    - **Rejected: separate `import type` lines**, the copy's style, which
      imports one module twice.
    - **Rejected: allowing both**, which leaves the style to each file.
  - GitHub's YAML matched as `*.{yml,yaml}`, in `.github/`, a root
    `action.{yml,yaml}` for a repo that is one action, and
    `actions/*/action.{yml,yaml}`, with its keys ordered as
    [How GitHub YAML keys are ordered](github-yaml-order.md) records.
  - **Rejected: `eslint-plugin-import-x`**, which older repos use: `nodenext`
    tsc already fails an unresolved import, and perfectionist sorts imports;
    those repos keep it as a block of their own.
- **`package.json` opens with `name`, `version` and `description`, then the rest
  alphabetized**, through `jsonc/sort-keys`' `pathPattern` options, the shape
  `yml/sort-keys` takes[^jsonc-sort-keys].
  - `exports`, `imports` and `typesVersions` take `order: { type: "ignore" }` at
    any depth, `publishConfig.exports` included, since the first matching
    condition, range or pattern wins; arrays are never sorted.
  - `scripts` stays alphabetical: npm and pnpm find a `pre` or `post` hook by
    its name.
  - **Rejected: `prettier-plugin-packagejson`'s order**, and plain alphabetical
    with no head, as [What the shared Prettier config holds](prettier-config.md)
    records.
  - **A repo names its own head keys with `packageJsonKeys`**, such as
    `["name", "version", "private", "description"]`, and the exemptions and
    nested sort stay; `packageJsonOrder({ keys })`, exported, builds the same
    options for a repo that wires `jsonc/sort-keys` itself (the owner chose on
    2026-11-29, on [#52]).
    - A repo's own `jsonc/sort-keys` options replace the kit's list rather than
      adding to it: run on 2026-11-29, a root entry alone stopped the nested
      sort, and one without the exemption sorted `exports` conditions, which
      `lint:fix` would move `default` above `types` for.
- **`jj-kit/pinned-uses` moves into `jj-kit-eslint-plugin`**, which the config
  turns on for GitHub's YAML (see
  [How the ESLint plugin is shaped](eslint-plugin.md)).
  - **Rejected: keeping it in jj-kit's `eslint-rules/`** until [#42] settles
    whether workflows go back to tags, since every consumer pins actions by SHA
    already; [#42] narrows its files if they do.
  - **Rejected: zizmor in its place**, a second tool in every repo's CI and
    outside the editor.
  - It accepts a local path through a dot folder, such as
    `./.github/workflows/ci.yml`, since GitHub keeps reusable workflows
    there[^github-reuse-workflows], and reads through a YAML anchor or tag; it
    reports an alias, which it can't follow.
    - **Rejected: skipping aliases**, which would let an unpinned value hide
      behind one (the owner chose on 2026-11-28).
- **The options are what the copies change today**, each documented on
  `KitEslintOptions` with an `@example`:
  - `tsconfigRootDir`, required;
  - `ignores`, `jsoncFiles`, `booleanPrefixes` and `sortModulesMainLast`, the
    `entry-point` custom group three of the owner's repos define;
    - **`sortModulesMainLast` narrows each glob to the kit's TypeScript files
      and ESLint's default JavaScript files**, `.js`, `.mjs` and `.cjs`, by
      pairing it with each extension's glob, so a JavaScript script under
      `scripts/*` sorts `main` last too ([#92], chosen in its run, which the
      owner delegated).
      - The kit leaves `perfectionist/sort-modules` off for JavaScript
        otherwise, so in a JavaScript file under the glob it turns the rule on,
        sorting the file's other functions and classes too; on espree, a
        statement such as `main();` still splits the sort, and a class stays
        above the code that uses it (run on 2026-12-10).
      - It turns `jj-kit/header-comment-spacing` on there too ([#217]), since
        `sort-modules` drags a JavaScript script's header or `// @ts-check`
        below its first function as it does in TypeScript, while the plugin's
        `recommended` covers the kit's TypeScript files only.
        - No `sort-imports` runs there, so it also asks for the blank line under
          a header above a first `import` or `require`, which nothing there
          moves; that's harmless, as the rule reports whether or not a move is
          pending.
      - It sorts case-insensitively there as in TypeScript, through
        perfectionist 5.14.0's default `ignoreCase`, since the kit's
        `settings.perfectionist` is set for TypeScript files only (run on
        2026-12-10).
      - ESLint 10.15.0 lints those three extensions with no `files` naming them,
        in `lib/config/default-config.js`, so the pairs add no file ESLint
        skips.
      - **Rejected: TypeScript files alone**, where a repo with JavaScript
        scripts copies `MODULE_GROUPS` and the custom group into an object of
        its own, which drifts on a perfectionist bump.
      - **Rejected: no narrowing**, which would run `sort-modules` on a `.json`
        or `.yaml` file under `scripts/*`, read to no purpose.
      - **Rejected: `.jsx` too, with `tsx`**, which would make ESLint lint a
        `.jsx` file it otherwise skips, and its default parser stops on JSX (run
        on 2026-12-10).
      - **Rejected: widening `sortImportsOverrides` the same way**, which the
        bullet on it above rejects: there the narrowing keeps an override from
        turning on rules the kit leaves off.
  - `sortImports` and `sortImportsOverrides`, both import rules' options, for
    every TypeScript file and per glob (see above);
  - `tsx`, which widens every TypeScript glob at once, test files included;
  - `vitest`, `true` or globs, with `@vitest/eslint-plugin` 1.6.28's
    `recommended`, `test` over `it`, `prefer-import-in-mock` and `valid-expect`
    allowing Vitest's `expect(value, message)`, and `jj-kit/test-phase-comments`
    ([#274]), since only the option says which files are tests;
    - **`jj-kit/table-test-description` and `vitest/require-top-level-describe`
      are on too** ([#275]), the two halves of the owner's test shape: a table
      named by `$description`, and every test and hook inside a `describe`.
      - Vitest's rule leaves alone a hook or test imported from another module,
        and reads Vitest's globals.
      - It doesn't know `suite` or `test.describe`, so it reports a test inside
        one unless a `describe` holds both.
      - Its `maxNumberOfTopLevelDescribes` stays unset, since many files test
        several units.
      - In jj-kit it reported 55 hooks and one test, in 36 files (run on
        2026-12-27); a hook several blocks need became a named function each of
        them registers.
      - **Rejected: one outer `describe` around such a file,** which re-indents
        the whole file and adds a level to every test's name.
      - **Rejected: `vitest/valid-title`'s `mustMatch` for the tables,** which
        takes one pattern for every `test` title, so a plain test would need
        `$description` too.
  - `allowDefaultProject`, for loose files no `tsconfig.json` includes, passed
    to typescript-eslint's project service[^tseslint-project-service].
    - typescript-eslint 8.73.0 keeps one project service per process, built from
      the first lint's options (read in typescript-estree's
      `createParseSettings.js`), so the option is fixed per process, and its
      test runs in a test file of its own.
  - **Rejected: a reserved `react` option**, which the issue first put in the
    type: an option that does nothing compiles and lints nothing extra, and
    adding it later is a minor release.
  - **Kept in this release: `vitest`**, which the issue allowed splitting off;
    jj-kit's own tests dogfood it.
  - **`@vitest/eslint-plugin` is a regular dependency, imported statically,**
    even with `vitest` off (the owner chose on 2026-11-28).
    - As of 2026-11-28 it adds 37 to 48 ms after the config's other plugins
      load, against a 5.98 s uncached `eslint .` of jj-kit; its 240 ms cold load
      is mostly `@typescript-eslint/utils`, which `typescript-eslint` loads
      anyway, and its dependencies are already installed through it.
    - **Rejected: a separate `./vitest` entry,** with the plugin as an optional
      peer: a breaking change that makes each repo pass `tsx` and its test globs
      itself, and gives up the kit's exact pin on the plugin.
    - **Rejected: an async `createConfig`** that imports presets only when
      they're on: every repo writes `await` for about 40 ms, though ESLint
      10.15.0 and jiti 2.7.0 load a top-level `await` config fine.
    - **Rejected: a lazy `require()`,** which loads the plugin's CommonJS build,
      a different object from its ESM one, so a repo that imports the plugin too
      gets `Cannot redefine plugin "vitest"`.
    - **Revisit when a preset brings dependencies the config doesn't already
      have**, such as a React preset's `eslint-plugin-react-hooks` and
      `eslint-plugin-jsx-a11y`; it can arrive as a separate entry or an async
      factory without changing `vitest`.
- **A repo with no `.gitignore` skips `includeIgnoreFile`**, which would throw
  on the missing file.
- **`.gitignore`'s patterns resolve from its own folder**, through
  `includeIgnoreFile`'s `gitignoreResolution`, as git reads them, rather than
  from the config file's folder; a test anchors `/ignored.json` in a subfolder.
  - The option is in `@eslint/config-helpers` 0.6.0 and later, which ESLint
    10.4.0 requires (read in each version's `dist/esm/index.js` and ESLint's
    `package.json` on unpkg on 2026-11-28).
- **`eslint` `^10.4.0` and `typescript` `>=6.0.0 <6.1.0` are peers.**
  - 10.4.0 is the first release whose `eslint/config` exports
    `includeIgnoreFile` (read `lib/config-api.js` at 10.3.0 and 10.4.0).
  - **Rejected: `^10`**, which the issue first wrote.
- **Each plugin it configures is a dependency, exact-pinned**, and
  `jj-kit-eslint-plugin` is `workspace:*`, published as an exact version.
- **jj-kit lints with the config's and the plugin's source, through their
  workspace `exports`.**
  - Each package's `exports` point at `./src/index.ts`, and `publishConfig`
    swaps in `dist/` for `exports` and `types` when pnpm packs
    it[^pnpm-publishconfig]; `changeset pack` packs with pnpm in a pnpm
    workspace (read in `@changesets/cli` 3.0.3's `getPublishTool`).
  - Node 26 runs the `.ts` source unbuilt, since it resolves the workspace
    symlink to a real path outside `node_modules`, and jiti, which loads
    `eslint.config.ts`, keeps one module per real path, so the root and the
    config share one plugin object.
  - `lint:package` runs `attw` on a `pnpm pack` tarball, since `attw --pack`
    runs `npm pack`, which ignores `publishConfig`.
  - **Rejected: linting from `dist/`**, already rejected in
    [How the ESLint plugin is shaped](eslint-plugin.md).
  - **Rejected: a custom export condition for the source**, which Node needs
    passed with `--conditions`, which an editor's ESLint server doesn't do.
  - **Rejected: bundling the plugin into the config**, which hands a consumer
    that also registers the plugin two objects under `jj-kit`.
  - **Rejected: tsconfig `paths`**, which fixes types but not Node or jiti.
- **Its tests lint fabricated files through ESLint's API** in a temp folder
  whose `tsconfig.json` sets `types: []` and includes only `src/`, so the
  fixtures need no `node_modules`.
  - The padding test also formats each fixed file with Prettier, on the repo's
    own Prettier config, so `prettier` is a dev dependency ([#273]).

## Why

- One package ends the drift between copies, and the options name exactly what
  each repo changed, so a repo's own taste stays a few visible lines.
- Linting with the source keeps jj-kit's lint on the code under review, with no
  build before `pnpm lint`, a hook or CI.

## Consequences

- A consumer installs the config with `eslint`, `jiti` and `typescript`, adds
  the `eslint-plugin-tsdoc` override, and gets a one-time `lint:fix` diff: every
  `package.json` reorders.
- `npm publish` from a package folder would publish `exports` naming `src/`;
  only tarballs pnpm packed are published.
- [#44]'s YAML rules turn on here: `jj-kit/multi-key-item-spacing` in the YAML
  block, for every YAML file, since AGENTS.md states it for every YAML list, and
  `jj-kit/emoji-job-step-names` in the GitHub YAML block, beside `pinned-uses`.
  - **Rejected: spacing only GitHub's YAML,** since the rule is fixable, so
    turning it on everywhere costs a consumer one `lint:fix` diff at most.

## Links

- [#10], the issue that built it.
- [#9], the plugin it registers.
- [#42], which may narrow `pinned-uses`' files.
- [#44], the YAML rules it turns on.
- [#56], which let a comment sit inside an import group.
- [#59], the rule for a blank line inside an import group.
- [#62], which made a long comment a block.
- [#69], which set both import rules' options at once.
- [#79], which built both rules' entries for a later config object.
- [#71], which turned on the long-regex rule.
- [#82], which registered the plugins for every file.
- [#91], which set import options per glob.
- [#123], which let a comment open a value or a list.
- [#256], which turned on the rule for a `.replace` that misses matches.
- [#273], which padded loops, `if`, `switch` and `try` statements, wrapped
  declarations and `return`.
- [#274], which asked each test for phase comments.
- [#275], which asked each table for `$description`, and hooks inside a
  `describe`.
- [#277], which asked for `function` declarations and one object parameter.
- [#300], which pads a statement Prettier wraps.
- [#1], the roadmap.

[^pnpm-publishconfig]:
    Run on 2026-11-28: pnpm 12.22.0's `pnpm pack` wrote `publishConfig`'s
    `exports` and `types` into the packed manifest, in place of the workspace's.

[^tseslint-project-service]:
    Read in typescript-eslint 8.73.0's code: a glob matches a path relative to
    `tsconfigRootDir`, a glob with `**` or a bare `*` throws, and more than 8
    matched files throws.

[^github-reuse-workflows]:
    The docs say "you locate reusable workflows in the `.github/workflows`
    directory of a repository" (read on 2026-11-28).

[^tseslint-type-side-effects]:
    Run on 2026-11-30: under `verbatimModuleSyntax`, TypeScript 6.0.3 emits
    `import {}` for `import { type A }`, and `no-import-type-side-effects`
    rewrites it to `import type { A }`.

[^import-group-comments]:
    Run on 2026-11-30 over 18 import-comment shapes, before and after
    `eslint --fix` and Prettier: the old config looped on every comment inside a
    group, and `partitionByComment: true` passed a local import sorted above the
    external group across a comment.

[^multiline-comment-style]:
    Read in `@stylistic/eslint-plugin` 6.0.1's source: its schema takes only the
    style, plus `checkJSDoc` and `checkExclamation` for `separate-lines`, and
    `starred-block` reports any group of two or more `//` lines. Run on
    2026-11-30 over jj-kit's `main`, it reported 114 two-line and 13 three-line
    runs, 58 of them opening with a test's `// Given`.

[^jsonc-sort-keys]:
    Read in eslint-plugin-jsonc 3.4.2's `parseOptions`, and run on 2026-11-28:
    `pathPattern` and `order` options, with `{ type: "ignore" }` to skip an
    object, the same shape as eslint-plugin-yml's `yml/sort-keys`.

[#1]: https://github.com/jjloneman/jj-kit/issues/1
[#9]: https://github.com/jjloneman/jj-kit/issues/9
[#10]: https://github.com/jjloneman/jj-kit/issues/10
[#42]: https://github.com/jjloneman/jj-kit/issues/42
[#44]: https://github.com/jjloneman/jj-kit/issues/44
[#52]: https://github.com/jjloneman/jj-kit/pull/52
[#56]: https://github.com/jjloneman/jj-kit/issues/56
[#59]: https://github.com/jjloneman/jj-kit/issues/59
[#60]: https://github.com/jjloneman/jj-kit/pull/60
[#62]: https://github.com/jjloneman/jj-kit/issues/62
[#69]: https://github.com/jjloneman/jj-kit/issues/69
[#71]: https://github.com/jjloneman/jj-kit/issues/71
[#79]: https://github.com/jjloneman/jj-kit/issues/79
[#82]: https://github.com/jjloneman/jj-kit/issues/82
[#91]: https://github.com/jjloneman/jj-kit/issues/91
[#92]: https://github.com/jjloneman/jj-kit/issues/92
[#123]: https://github.com/jjloneman/jj-kit/issues/123
[#134]: https://github.com/jjloneman/jj-kit/issues/134
[#186]: https://github.com/jjloneman/jj-kit/issues/186
[#216]: https://github.com/jjloneman/jj-kit/issues/216
[#217]: https://github.com/jjloneman/jj-kit/issues/217
[#256]: https://github.com/jjloneman/jj-kit/issues/256
[#273]: https://github.com/jjloneman/jj-kit/issues/273
[#274]: https://github.com/jjloneman/jj-kit/issues/274
[#275]: https://github.com/jjloneman/jj-kit/issues/275
[#277]: https://github.com/jjloneman/jj-kit/issues/277
[#295]: https://github.com/jjloneman/jj-kit/pull/295
[#300]: https://github.com/jjloneman/jj-kit/issues/300
