---
type: Reference
title: "Consuming the kit"
description:
  "How a repo installs and wires each kit package, action and reusable workflow,
  pins actions and workflows by SHA with a version comment that the kit's
  Renovate preset updates, may lock its workflows with GitHub's workflow
  lockfile, and excludes the kit from its own dependency moratorium."
tags:
  - actions
  - changesets
  - consumers
  - moratorium
  - packages
  - pinning
  - renovate
  - reusable-workflows
  - setup-action
  - workflow-lockfile
status: stable
generated: { by: "claude-code/claude-opus-5-6", at: "2027-01-01T18:54:54Z" }
verified:
  - { by: "human:jjloneman", at: "2026-12-15T20:01:01Z" }
  - { by: "human:jjloneman", at: "2026-12-16T01:11:25Z" }
  - { by: "human:jjloneman", at: "2026-12-17T06:06:44Z" }
  - { by: "human:jjloneman", at: "2026-12-20T00:48:19Z" }
  - { by: "human:jjloneman", at: "2026-12-24T22:37:38Z" }
  - { by: "human:jjloneman", at: "2026-12-25T07:14:32Z" }
  - { by: "human:jjloneman", at: "2026-12-25T08:08:06Z" }
  - { by: "human:jjloneman", at: "2026-12-25T08:31:34Z" }
  - { by: "human:jjloneman", at: "2026-12-25T09:28:55Z" }
  - { by: "human:jjloneman", at: "2026-12-25T10:57:33Z" }
  - { by: "human:jjloneman", at: "2026-12-25T17:48:12Z" }
  - { by: "human:jjloneman", at: "2026-12-27T08:42:04Z" }
  - { by: "human:jjloneman", at: "2026-12-27T08:42:16Z" }
  - { by: "human:jjloneman", at: "2026-12-27T14:23:22Z" }
  - { by: "human:jjloneman", at: "2026-12-27T15:26:24Z" }
  - { by: "human:jjloneman", at: "2026-12-27T16:26:39Z" }
  - { by: "human:jjloneman", at: "2026-12-28T00:30:19Z" }
  - { by: "human:jjloneman", at: "2026-12-28T01:36:33Z" }
  - { by: "human:jjloneman", at: "2026-12-28T14:47:32Z" }
  - { by: "human:jjloneman", at: "2026-12-28T15:00:41Z" }
  - { by: "human:jjloneman", at: "2026-12-28T16:14:13Z" }
  - { by: "human:jjloneman", at: "2026-12-30T20:24:24Z" }
  - { by: "human:jjloneman", at: "2026-12-31T13:36:10Z" }
  - { by: "human:jjloneman", at: "2027-01-02T04:01:38Z" }
---

# Consuming the kit

- **For a new repo, run `pnpm create @jjloneman/jj-kit <name>`**, which sets up
  each piece below that fits the repo (see [create-jj-kit](#create-jj-kit)),
  except these three, left to add by hand where they're wanted:
  - `jj-kit-zsh-lint`, for a repo with zsh scripts;
  - the Renovate presets;
  - the workflow lockfile.
- **In a repo that's already there, start with
  `pnpm dlx @jjloneman/jj-kit-doctor`**, run in the repo: it lists what the repo
  already uses from the kit, what's outdated or missing, and which section below
  sets each piece up (see [jj-kit-doctor](#jj-kit-doctor)).
- **As of 2026-11-28,** `jj-kit-changesets-changelog`, `jj-kit-eslint-config`,
  `jj-kit-eslint-plugin`, `jj-kit-git-hooks`, `jj-kit-prettier-config`,
  `jj-kit-tsconfig` and the `pack-release`, `require-changeset`, `setup` and
  `version-or-release` actions are built; no other package or action is.
  - As of 2026-11-28, none is on npm under these names: only
    `changesets-changelog` was published, as
    `@jjloneman/kit-changesets-changelog@0.1.0`, before [#45] renamed the
    packages.
- **As of 2026-12-13,** `jj-kit-agents-size` and `jj-kit-readme-badges` are
  built too.
- **As of 2026-12-14,** the `owner-approval` action and the `scorecard` reusable
  workflow are built too.
- **As of 2026-12-15,** `jj-kit-doctor` is built too.
- **As of 2026-12-25,** `jj-kit-vitest-config` is built too.
- **As of 2026-12-25,** `jj-kit-zsh-lint` is built too.
- **As of 2026-12-27,** the `pr-title` action is built too.
- **As of 2026-12-31,** `jj-kit-agents-conventions` is built too.
- **As of 2027-01-01,** `create-jj-kit` is built too.
- Each section below is filled in by the PR that ships it.
- For a reader in another repo: what to install, what to write, and what to
  delete.

## Requirements

- **Node 26 and pnpm** for the repo's tooling, whatever Node its own published
  code supports (see
  [Why the kit supports Node 26 only](../decisions/node-26-only.md)).
  - `jj-kit-zsh-lint` runs no Node, but only runs on macOS.
- **For the actions, a Linux or macOS runner and `@changesets/cli` 3 or later**
  (see
  [What the actions require of a consumer](../decisions/action-requirements.md)).
- **Install every package as an exact-pinned dev dependency:**

  ```sh
  pnpm add --save-dev --save-exact @jjloneman/jj-kit-<name>
  ```

  - `jj-kit-changesets-changelog` is the exception in a workspace whose release
    job passes `install: root`; see [its section](#jj-kit-changesets-changelog).

## Dependency moratorium

- **A repo with a release-age floor excludes the owner's own packages**, so a
  kit release, including a fix, is usable the day it ships:

  ```yaml
  # pnpm-workspace.yaml
  minimumReleaseAge: 10080
  minimumReleaseAgeExclude:
    - "@jjloneman/*"
  ```

- **A repo whose Renovate config sets `minimumReleaseAge` exempts the kit there
  too**, since Renovate doesn't read pnpm's exclusion: the packages by
  `@jjloneman/*`, and the actions, whose updates come from git tags, by
  `jjloneman/jj-kit`.
  - Put the rule last in `packageRules`, since a later rule that sets
    `minimumReleaseAge` wins.

  ```json
  {
    "packageRules": [
      {
        "matchPackageNames": ["@jjloneman/*", "jjloneman/jj-kit"],
        "minimumReleaseAge": "0 days"
      }
    ]
  }
  ```

- The kit's own dependencies still go through the floor, since they come from
  other publishers.

## Packages

### create-jj-kit

- **It starts a new repo**, and isn't installed in one:

  ```sh
  pnpm create @jjloneman/jj-kit <name>
  ```

- It asks whether the repo is public, holds code and is published to npm, or
  takes each as a flag, such as `--private --code --no-npm`.
- `--github` also commits it, pushes it and sets it up on GitHub.
- **If a run fails, run the same command again**: it picks up where it stopped.
- **A release-age floor in the user's own pnpm settings excludes
  `@jjloneman/*`** too, as [the moratorium](#dependency-moratorium) does for a
  repo, or pnpm picks an older release of the command.
- Its [README](../../packages/create/README.md) has the options and what it
  writes.

### jj-kit-agents-conventions

- **Install it**, then name its command in two scripts:

  ```json
  {
    "scripts": {
      "agents:conventions": "jj-kit-agents-conventions",
      "agents:conventions:check": "jj-kit-agents-conventions --check"
    }
  }
  ```

- **Run `pnpm agents:conventions` once.** It adds the shared conventions to
  `AGENTS.md`, at its end, between two marker comments, and leaves the rest of
  the file as it was; the block may then be moved, markers and all.
  - `AGENTS.md` must exist: in a repo with none, make one first, with at least a
    title.
- **Delete each rule of the repo's own that the block repeats**, which also
  makes room for it: it takes about 3 KB of the file's 24 KiB.
- **Run the writer in the repo's combined check**, after the formatter and
  before `agents:size`, and the check in CI:

  ```yaml
  - run: pnpm format:check
  - run: pnpm agents:conventions:check
  - run: pnpm agents:size
  ```

- **Switch off a rule the repo does another way** with a comment on a line of
  its own, outside the block, best right above the repo's own rule:

  ```md
  <!-- jj-kit-conventions:off issues/branches: branches follow the ticket here -->

  - **Branches are named after the ticket**, such as `T-12-fix-login`.
  ```

  - The reason is required, and the comment may wrap anywhere.
  - A section's name alone, such as `off testing: <reason>`, switches off all of
    it; `jj-kit-agents-conventions --list` prints every name.

- **Let Renovate rewrite the block when it bumps the package** by extending the
  kit's preset, since the check fails until the block matches the new version:

  ```json
  { "extends": ["github>jjloneman/jj-kit//renovate/agents-conventions"] }
  ```

  - It gives the package a PR of its own, installs the new version with no
    install scripts, runs its command and commits only `AGENTS.md`.
  - **A repo that groups npm updates itself leaves the package out of its
    group**, with `"!@jjloneman/jj-kit-agents-conventions"` in that rule's
    `matchPackageNames`: Renovate reads a repo's own rules after a preset's, so
    the group would win.
  - **It runs a new release's code on the runner before anyone reviews it.**
  - It's for a pnpm repo whose `AGENTS.md` is at the root, on a self-hosted
    Renovate whose admin config's `allowedCommands` match both commands, such as
    `"^pnpm install --frozen-lockfile --ignore-scripts$"` and
    `"^node_modules/\\.bin/jj-kit-agents-conventions$"`; opt in only once they
    do, since Renovate marks a command it may not run as an artifact error.
  - Its task replaces the repo's own root `postUpgradeTasks` for this one
    update, so a repo whose root task writes a changeset copies the rule into
    its own config, with that command added, and the changeset's path in
    `fileFilters`, or Renovate drops the file.
  - Without the preset, run `pnpm agents:conventions` on each bump's branch by
    hand.

- Its [README](../../packages/agents-conventions/README.md) has the comments'
  exact form and the exit codes.

### jj-kit-agents-size

- **Install it**, then name its command in a script:

  ```json
  { "scripts": { "agents:size": "jj-kit-agents-size" } }
  ```

- **Run it after formatting**, in the repo's combined check right after the
  formatter, and in CI right after the format check, so it measures `AGENTS.md`
  as Prettier wraps it:

  ```yaml
  - run: pnpm format:check
  - run: pnpm agents:size
  ```

- **It checks `AGENTS.md` in the folder it runs in**, which is the repo root for
  a `package.json` script, against 24,576 bytes; give a path,
  `--budget <bytes>`, or both to change them, such as
  `jj-kit-agents-size --budget 16384 docs/AGENTS.md`.
- **A repo with nested AGENTS.md files adds `--nested`**, which also fails any
  chain of them, from the top file down to a folder holding one, that reaches
  32,768 bytes, or `--combined-budget <bytes>`; it lists them with `git`, so it
  needs `git` on `PATH` and must run at the repo's top.
- Under GitHub Actions a failure is an error annotation on the file, named as
  given, so give a path relative to the repo root.
- **Delete** any copied `check-agents-size.sh` and the script that ran it.
- Its [README](../../packages/agents-size/README.md) has the options and exit
  codes.

### jj-kit-changesets-changelog

- **Install it**, then name it in `.changeset/config.json`:

  ```json
  { "changelog": "@jjloneman/jj-kit-changesets-changelog" }
  ```

  - **In a workspace whose release job passes `setup`'s `install: root`**,
    install it into the root's `dependencies` instead, with `@changesets/cli`,
    which it peers on, since that job installs nothing else:

    ```sh
    pnpm add --save-exact -w @jjloneman/jj-kit-changesets-changelog
    ```

- **Delete** any copied formatter script and the `changelog` path that loaded
  it.
- **A repo on `@jjloneman/kit-changesets-changelog`**, its name through 0.1.0,
  swaps the dependency and the `changelog` entry for the new name, since
  Renovate doesn't follow a rename.
- **Run `changeset version` from the repo root**, since the formatter reads git
  from the current directory; the changesets CLI and action already do.
- **Keep PR titles conventional**, `<type>(<scope>): <gitmoji> <subject>`, since
  each squash commit's subject becomes its changelog line's prefix.

### jj-kit-doctor

- **Run it, with nothing to install**, from anywhere in the repo:

  ```sh
  pnpm dlx @jjloneman/jj-kit-doctor
  ```

  - It needs `git` on `PATH`, and a repo with a release-age floor excludes the
    kit first, as [Dependency moratorium](#dependency-moratorium) says.

- **In a private repo, add `--private`**, which marks the pieces that work in
  public repos only as not applicable.
- **For a script or an agent, add `--json`**, which prints the same report as
  JSON.
- **It only reads**: take each next step it prints together with the section it
  links, which has the rest of that piece's setup.
- **A missing piece may be a choice**, so without `--check` it exits 0 whatever
  it finds.
- **To keep the repo from drifting, run `jj-kit-doctor --check` in its `check`
  script**, which exits 1 when a piece the repo could use is missing, a default
  ignore rule needs something (as of 2026-12-25, [#283] and [#285]), that script
  isn't seen to run a kit tool the repo uses (as of 2026-12-27, [#296]), or a
  repo that uses the kit's git hooks lacks a hook's file (as of 2026-12-28,
  [#311]):

  ```sh
  pnpm add --save-dev --save-exact @jjloneman/jj-kit-doctor
  ```

  ```json
  {
    "scripts": {
      "check": "pnpm lint && pnpm kit:check",
      "kit:check": "jj-kit-doctor --check"
    }
  }
  ```

  - **Don't name the script `doctor`**: `pnpm doctor` runs pnpm's own command of
    that name instead, which exits 0 (run on pnpm 12.30.1, as of 2026-12-25).
  - It needs Node 26 or later and a `git` that trusts the folder, or it fails,
    but no network: it looks up no versions, so the plain command stays the one
    that says what's outdated.
  - Add `--workspace-root` to the install in a workspace, and `--private` to the
    script in a private repo.
  - **Install it rather than running it through `pnpm dlx`**, which runs the
    latest version: pinned, a new kit piece fails only the Renovate PR that
    bumps the doctor, where the repo sets the piece up or skips it.
  - A repo that groups its npm updates gets that bump inside the group's PR,
    which a new piece then holds back; a rule of its own for
    `@jjloneman/jj-kit-doctor` keeps it apart.

- **Add each default ignore rule the report lists to the repo's `.gitignore`**,
  such as `.vscode/settings.json`, `.DS_Store` or `dist/`, and stop tracking a
  file that matches one, by the steps it prints (as of 2026-12-25, [#285]).
  - `git rm --cached` keeps the local copy, but back a settings file up first:
    checking out or rebasing across that commit can delete it, and other clones
    can lose theirs when they pull it.
  - The doctor README's [table](../../packages/doctor/README.md#the-rules) has
    every rule and which repos it's asked for in.

- **Have the `check` script run each kit tool the repo uses**, joined by `&&`,
  directly or through `pnpm <script>`, such as `eslint`, `tsc`, `prettier` and
  `vitest --coverage` (as of 2026-12-27, [#296]).
  - The doctor README's [table](../../packages/doctor/README.md#the-gates) has
    every gate, and
    [How the script is read](../../packages/doctor/README.md#how-the-script-is-read)
    what it can follow.
  - Skip a gate that runs where the doctor can't see, such as inside a script
    file, with that as the reason.

- **Give each git hook the report lists its file**, such as
  `.githooks/commit-msg`, by the step it prints (as of 2026-12-28, [#311]).
  - The doctor README's [table](../../packages/doctor/README.md#the-hooks) has
    each hook, and
    [How a hook is judged](../../packages/doctor/README.md#how-a-hook-is-judged)
    what counts as one: any executable file, so a hand-written hook passes,
    unless it names a command the package is too old for.
  - Skip a hook that runs from another folder, such as lefthook's, with that as
    the reason.

- **List each piece, ignore rule, gate or git hook the repo leaves out on
  purpose in its root `package.json`**, by the name the report prints, with the
  reason:

  ```json
  {
    "jj-kit": {
      "skip": {
        ".vscode/settings.json": "this fork shares its settings",
        "@jjloneman/jj-kit-tsconfig": "this repo extends a framework's config",
        "check/lint": "scripts/lint.zsh runs it",
        "hooks/pre-push": "CI typechecks each push",
        "scorecard": "nothing to score yet"
      }
    }
  }
  ```

  - A skip with no reason fails the check, and so does one that no longer
    applies: of a piece the repo now uses, of an ignore rule with nothing to
    fix, of a gate `check` already runs, of a git hook the repo already has, of
    any that's already not applicable, or of a name the doctor doesn't know.

- Its [README](../../packages/doctor/README.md) has each state, what it checks,
  what fails the check, the JSON's shape and the exit codes.

### jj-kit-eslint-config

- **Install it with `eslint`, `jiti` and `typescript`**, ESLint 10.4 or later,
  then delete the plugins it brings, such as `@eslint/js`, `typescript-eslint`,
  `eslint-plugin-perfectionist`, `-tsdoc`, `-jsonc` and `-yml`:

  ```sh
  pnpm add --save-dev --save-exact @jjloneman/jj-kit-eslint-config eslint jiti typescript@6.0.x
  ```

- **Lift `eslint-plugin-tsdoc`'s `@typescript-eslint/utils`** with a pnpm
  `overrides` entry, as jj-kit's own `pnpm-workspace.yaml` does, since its
  `~8.56.0` range stops at TypeScript 5 (as of `eslint-plugin-tsdoc` 0.5.4).
- **Replace the copied `eslint.config.ts`** with a `createConfig` call, then the
  repo's own rules after it:

  ```ts
  import { createConfig } from "@jjloneman/jj-kit-eslint-config";
  import { defineConfig } from "eslint/config";

  export default defineConfig(
    createConfig({ tsconfigRootDir: import.meta.dirname, vitest: true }),
    { files: ["scripts/**/*.ts"], rules: { "no-console": "off" } }
  );
  ```

  - Its README's
    [options table](../../packages/eslint-config/README.md#️-options) lists every
    option, with its default and what it does.
  - Keep rules only the repo needs, and drop each block the config now covers.
  - Don't register a plugin the config brings from another copy, for any file:
    ESLint refuses two different objects under one key, and the config registers
    `@typescript-eslint`, `@stylistic`, `tsdoc`, `perfectionist` and `jj-kit`
    for every file.

- **Delete** any copied `eslint-rules/` rule the plugin now ships, such as
  `no-dotted-jsdoc-param` and `pinned-uses`, with its `local/` registration and
  tests, and rename `local/` in `eslint-disable` comments to `jj-kit/`.
- **Expect a one-time `pnpm lint:fix` diff**: every `package.json` reorders to
  `name`, `version`, `description` first, and a repo new to the strict typed
  presets gets their findings too.
  - A regex past 80 columns is reported too: `lint:fix` splits a long
    alternation into `String.raw` pieces, and any other one is rebuilt from
    named pieces by hand.
- **Expect comments past column 80 to be reported when upgrading from 0.2.0**,
  by `jj-kit/max-comment-length`, on since 0.3.0.
  - **From 0.4.0, `lint:fix` wraps the simple ones** in JavaScript and
    TypeScript: a one-line `/** … */` comment of plain prose, with or without
    one trailing `@example`, and a `//` comment with no other beside it that
    fits on two lines.
  - The rest are wrapped by hand, such as a line inside a multi-line block; the
    rule's [page](../../packages/eslint-plugin/docs/rules/max-comment-length.md)
    lists them.
  - In okf-tools, 137 errors were reported and 39 were left after the fix (run
    on its `main` at `aa1988e` on 2026-12-14).
  - **To upgrade first and wrap later, turn the rule off** in the last config
    object, then delete that object once the comments are wrapped:

    ```ts
    export default defineConfig(
      createConfig({ tsconfigRootDir: import.meta.dirname }),
      { rules: { "jj-kit/max-comment-length": "off" } }
    );
    ```

- **Expect missing blank lines to be reported when upgrading to 0.6.0**, by
  `@stylistic/padding-line-between-statements`: around each loop, `if`, `switch`
  and `try`, and each statement that wraps, and above a `return`.
  - `pnpm lint:fix`, then `pnpm format`, fixes every one in formatted code; in
    jj-kit that was 274 reports in 86 files (run on 2026-12-25).
  - Run the two twice in a repo's own check script, since a statement Prettier
    wraps is padded only by the next `pnpm lint:fix`.

- **With `vitest` on, expect tests with no phase comments to be reported when
  upgrading to 0.6.0**, by `jj-kit/test-phase-comments`: each test marks at
  least one phase, such as `// Given - a failed entry`.
  - `pnpm lint:fix` only adds the blank line between two stacked phases; in
    jj-kit that was 183 of them in 38 files, and nothing else was reported (run
    on 2026-12-25).
  - The comments are written by hand; the rule's
    [page](../../packages/eslint-plugin/docs/rules/test-phase-comments.md) shows
    each form.
  - To upgrade first and write them later, turn the rule off, as above for
    `jj-kit/max-comment-length`.

- **With `vitest` on, expect table tests and hooks to be reported when upgrading
  to 0.7.0**, with no autofix for either:
  - `jj-kit/table-test-description` reports a `test.each` or `describe.each`
    title with no `$description`, and a row with no `description`; in jj-kit
    that was 32 of 252 tables (run on 2026-12-27);
  - `vitest/require-top-level-describe` reports a test or a hook, such as a
    file's `afterEach`, outside any `describe`; in jj-kit that was 56 in 36
    files (run on 2026-12-27);
    - move a hook into each `describe` that needs it, sharing a named function,
      as `afterEach(removeRepos)`, where several do;
    - it doesn't read `suite` or `test.describe`, so use `describe` for the
      outermost block;
  - the rule's
    [page](../../packages/eslint-plugin/docs/rules/table-test-description.md)
    shows how to name a table; to upgrade first and rewrite later, turn either
    rule off the same way.

- **A `.replace` that changes only the first match may be reported when
  upgrading to 0.7.0**, by `jj-kit/no-first-only-replace`, with no autofix.
  - It reads only patterns such as `"\n"` or `"&"`; in jj-kit that was none of
    68 calls with a string pattern (run on 2026-12-28).
  - Use `replaceAll`, or, where only the first is meant, turn the rule off on
    that line and say why; the rule's
    [page](../../packages/eslint-plugin/docs/rules/no-first-only-replace.md)
    lists every pattern.

- **Expect named arrows and functions with several parameters to be reported
  when upgrading to 0.7.0**, with no autofix for either:
  - `func-style` reports an arrow or a function expression bound to a variable,
    as `const parse = () => …`; in jj-kit that was 42, 34 of them in tests (run
    on 2026-12-30);
    - write a `function` declaration, or, in a test, pass the arrow straight to
      `expect(…)`;
    - a declaration forgets that a check above it ruled out `undefined`, so bind
      the checked value to a new `const` first;
    - give a `let` that's assigned again a type, as
      `let stop: () => void = () => undefined`;
  - `jj-kit/prefer-object-param` reports a named function with two or more
    parameters; in jj-kit that was 3 (run on 2026-12-30);
    - where a framework or another file fixes the signature, bind the function
      to a `const` with that type; the rule's
      [page](../../packages/eslint-plugin/docs/rules/prefer-object-param.md)
      shows how;
  - to upgrade first and rewrite later, turn either rule off, as above for
    `jj-kit/max-comment-length`.

### jj-kit-eslint-plugin

- **Install it**, with ESLint 10.2 or later:

  ```sh
  pnpm add --save-dev --save-exact @jjloneman/jj-kit-eslint-plugin
  ```

- **A repo on `jj-kit-eslint-config` already has it**, registered and on; the
  steps below are for a repo that uses the plugin alone.
- **Extend its `recommended` config** for the files it should lint:

  ```ts
  import kitPlugin from "@jjloneman/jj-kit-eslint-plugin";
  import { defineConfig } from "eslint/config";

  export default defineConfig({
    extends: [kitPlugin.configs.recommended],
    files: ["**/*.ts"],
  });
  ```

- **Turn the YAML rules on by hand**, since `recommended` leaves out a YAML
  rule: `jj-kit/multi-key-item-spacing` for every YAML file, and
  `jj-kit/emoji-job-step-names` and `jj-kit/pinned-uses` for GitHub's YAML; the
  plugin's [README](../../packages/eslint-plugin/README.md) has the snippet.
- **Delete** any copied `eslint-rules/no-dotted-jsdoc-param` or `pinned-uses`
  rule and its `local/` registration.
- **Rename** any `eslint-disable` comment naming `local/no-dotted-jsdoc-param`
  or `local/pinned-uses` to its `jj-kit/` name, since the rule ID's prefix is
  the plugin's namespace.

### jj-kit-git-hooks

- **Install it**, and have `prepare` point git at `.githooks/`, in each worktree
  too:

  ```json
  {
    "scripts": {
      "prepare": "git config core.hooksPath .githooks; git config extensions.worktreeConfig > /dev/null && git config --worktree core.hooksPath .githooks || true"
    }
  }
  ```

  - A repo whose `prepare` is only `git config core.hooksPath .githooks || true`
    replaces it, or a worktree the Claude desktop app makes runs the main
    checkout's hooks.
  - Run `pnpm run prepare` once in each worktree that's already installed; the
    package's [README](../../packages/git-hooks/README.md#-setup) says when it's
    needed again.

- **Replace each copied hook with one line**, keeping the file executable:
  - `.githooks/commit-msg`: `exec pnpm exec jj-kit-commit-msg "$@"`, new to most
    repos; `"$@"` passes on the message file;
  - `.githooks/pre-commit`: `exec pnpm exec jj-kit-pre-commit`, with
    `--no-eslint` in a repo without ESLint;
  - `.githooks/pre-push`: `exec pnpm exec jj-kit-pre-push "$@"`, with `--test`
    in a repo that also tested before each push; `"$@"` passes on git's
    arguments, without which it can't skip a push that only deletes.
  - Each file keeps its `#!/bin/sh` line.
- **Set the repo's commit scopes and types** in its root `package.json`, which
  `jj-kit-commit-msg` and the [pr-title](#pr-title) action both read:

  ```json
  {
    "jj-kit": {
      "commits": {
        "scopes": ["api", "repo"],
        "types": { "ci": ["🤖"], "config": ["🔧"] }
      }
    }
  }
  ```

  - With no `scopes`, any lowercase one passes; the scopes Renovate, Changesets
    and okf-tools write pass either way.
  - `types` is only for what differs from the default table in the
    [README](../../packages/git-hooks/README.md#-jj-kit-commit-msg); an empty
    list drops a type.

- **A repo that keeps OKF records** needs okf-tools 0.7 or later, and
  `okf.bundles` and `okf.rules` in its `package.json`, or `bundles` and `rules`
  in an `okf.config.json`: the pre-commit hook then runs `okf check --fix` on
  its staged records.
  - `okf.config.json` needs okf-tools 0.9, `jj-kit-git-hooks` 0.3 and, for an
    `📚 OKF` badge, `jj-kit-readme-badges` 0.3: an older hook finds no bundles
    there and skips the records without a message, and an older badge command
    checks no bundle.
  - `jj-kit-eslint-config` 0.5 allows comments in it; with an older one, name it
    in `jsoncFiles`.
  - The fix covers only the rules `okf.rules` turns on; `"recommended"` turns on
    every one okf calls safe to fix unwatched, and with none set it fixes
    nothing.
  - An error the fix leaves in one stops the commit, so run
    `pnpm exec okf check --fix`, then the formatter, over every record first;
    `--no-okf` in `.githooks/pre-commit` leaves the step out.
  - From okf-tools 0.8, `"recommended"` also turns on `unsigned-not-draft`,
    which the fix can't clear: a record that needs a sign-off and isn't a draft
    stops the commit until `pnpm exec okf touch --draft --by <producer> <path>`
    re-stamps an edited one, or `status: draft` is written by hand on one no one
    edited.
    - It finds nothing while `okf.verifiedBy` and `okf.signers` name no one.
    - `"unsigned-not-draft": "off"` beside `"extends": "recommended"` turns it
      off; an okf-tools older than 0.8 refuses a config that names it.
- **Keep a hook local** when it holds the repo's own logic, such as one that
  runs [jj-kit-zsh-lint](#jj-kit-zsh-lint) over an export of the index.
- Its [README](../../packages/git-hooks/README.md) has how each kind of staged
  file is handled and the known limits.

### jj-kit-prettier-config

- **Install it with `prettier`**, then delete the repo's own
  `prettier-plugin-sh` and `sh-syntax`, which it brings.
- **Re-export it** as the repo's `prettier.config.ts`:

  ```ts
  export { default } from "@jjloneman/jj-kit-prettier-config";
  ```

  - A repo with zsh scripts names them instead:
    `export default createZshConfig({ files: ["bin/*"] })`, from
    `@jjloneman/jj-kit-prettier-config/zsh`.

- **Keep the repo's own settings by spreading the base**, then adding to its
  `OVERRIDES` and `PLUGINS` exports, since setting `overrides` or `plugins`
  replaces the base's; its [README](../../packages/prettier-config/README.md)
  has the example.
  - Typical keepers: language plugins such as `prettier-plugin-toml`, listed by
    name.
- **Expect Markdown to be wrapped at 80 columns when upgrading from 0.1**, all
  but changesets and each `CHANGELOG.md`.
  - **Run `pnpm format` in the update's own commit**: a repo that didn't wrap
    its Markdown fails `pnpm format:check` until then, or, with no such check,
    has each file rewrapped as it's next committed.
  - **Then run `pnpm agents:size`**, where the repo has it: each wrapped line's
    indent adds bytes, so an AGENTS.md just under its budget can go over it;
    trim it in the same commit.
  - **Delete the repo's own `proseWrap: "always"` for all Markdown**, whether a
    copied override or a top-level setting: it wins over the base's exclusions,
    so changelogs would still wrap, and a top-level one rewraps changesets and
    YAML too.
  - **To keep wrapping only one folder**, keep its override, after one that sets
    `proseWrap: "preserve"` for `*.md`.
  - **To keep a folder unwrapped, add a later override** that sets
    `proseWrap: "preserve"` for it, or for `*.md` to turn the wrap off; an
    `excludeFiles` on the repo's own wrap no longer does it.
- **Drop `prettier-plugin-packagejson`** if the repo sorts `package.json` with
  the kit's ESLint config, or the two fight over key order.
- **Expect a one-time diff** in a repo that used other `trailingComma` settings.

### jj-kit-readme-badges

- **Install it**, then name its command in two scripts, over every README with a
  badge row:

  ```json
  {
    "scripts": {
      "badges": "jj-kit-readme-badges README.md packages/*/README.md",
      "badges:check": "jj-kit-readme-badges --check README.md packages/*/README.md"
    }
  }
  ```

- **Run the write right after the formatter** in the repo's combined check, and
  the `--check` in CI right after the format check:

  ```yaml
  - run: pnpm format:check
  - run: pnpm badges:check
  ```

- **Ask for more badges in that README's `package.json`**, under
  `jj-kit.badges`: either row takes opt-in ones, such as `"stars": true`, and
  `custom` ones the kit doesn't make.

- **The first run replaces a hand-written row** of shields.io `[![` lines right
  under the `#` title with the generated one, between
  `<!-- jj-kit-badges:start -->` and `<!-- jj-kit-badges:end -->`; a row that
  mixes them with another image link, such as a logo, fails instead, so put the
  markers there by hand.
- **A package's facts the files can't give go in its `package.json`**, under
  `jj-kit.badges`, such as `"coverage": 100` or the OKF record its `📚 OKF`
  badge links to.
- Its [README](../../packages/readme-badges/README.md) has both sets, each
  setting and the exit codes.

### jj-kit-tsconfig

- **Install it**, with `typescript` 6 and, for `node.json` or `lib.json`,
  `@types/node` at the oldest Node the repo's published code supports.
- **Extend one base by how the code runs**, keeping `include`, `outDir` and
  `rootDir` in the repo's own `tsconfig.json`, since they resolve against the
  file that sets them:

  ```json
  {
    "extends": "@jjloneman/jj-kit-tsconfig/node.json",
    "include": ["src", "*.config.ts"]
  }
  ```

  - `node.json` for code Node runs under type stripping, `bundler.json` for
    bundled code, and `lib.json` for a published package.
  - **Compose two with an `extends` array**, later ones winning, such as
    `["@jjloneman/jj-kit-tsconfig/lib.json", "@jjloneman/jj-kit-tsconfig/node.json"]`
    for a package whose source Node also runs directly, as jj-kit's own configs
    do.

- **Delete every option the base already sets**, keeping only the repo's own.
  - Relative imports under `node.json` and `lib.json` need a file extension;
    `node.json` takes the `.ts` name, and `lib.json` alone the emitted `.js`.
- **`node.json` and `lib.json` need `"type": "module"`** in the repo's
  `package.json`: under `nodenext`, `verbatimModuleSyntax` rejects importing or
  exporting a value in a CommonJS file (TS1295, TS1287).
- **A `lib.json` package that tsdown builds sets `noEmit: true`**, unless it
  also extends `node.json`, or a plain `tsc` typecheck writes `.js` and `.d.ts`
  files beside its sources.
- **A `lib.json` package that emits with tsc sets `outDir` and `rootDir`**;
  TypeScript 6 reports TS5011 when `outDir` is set without `rootDir`.
- **A web app on `bundler.json` adds `"dom"` to `lib`**, as `["es2025", "dom"]`.
- **A package that supports a Node older than 26** lowers `target` and `lib`
  from `es2025` to match.

### jj-kit-vitest-config

- **Install it**, with `vitest` and `@vitest/coverage-v8` 5.0.4 or later.
- **Call it in `vitest.config.ts`**, naming the repo's folder, the source files
  coverage measures and the test files:

  ```ts
  import type { ViteUserConfig } from "vitest/config";

  import { createConfig } from "@jjloneman/jj-kit-vitest-config";

  const CONFIG: ViteUserConfig = createConfig({
    root: import.meta.dirname,
    sources: ["src/**/*.ts"],
    tests: ["src/**/*.test.ts"],
  });

  export default CONFIG;
  ```

  - `sources` covers every folder that holds code, such as `scripts/` too, since
    code it doesn't match is never measured.
  - A workspace passes `projects` in place of `tests`.

- **Run the gate in CI and the combined check**, as
  `"test:coverage": "vitest run --coverage"`: plain `vitest run` measures
  nothing, so it never fails on coverage.
- **Give each file left out a reason**, as
  `exclude: { "src/main.ts": "only calls main(), which the tests import" }`.
  - Better, keep a script's logic in a module the tests import, behind a thin
    entry, since coverage doesn't follow a child process.
- **Add any other Vitest setting with `mergeConfig`** from `vitest/config`.
- **Delete the config's own `coverage` block**: the provider, the thresholds and
  the reporters are all set.
- Its [README](../../packages/vitest-config/README.md) has every option, what
  makes the config fail, and how to name a workspace's projects.

### jj-kit-zsh-lint

- **Install it** on macOS, then write `zsh-lint.config.zsh` at the repo's root,
  naming the commands someone runs and the files they source:

  ```zsh
  # How this repo's zsh is checked.
  ENTRY_FILES=(bin/* scripts/*.zsh)
  SOURCED_FILES=(lib/*.zsh)
  ```

- **Name the command in a script**, and run it in the repo's combined check:

  ```json
  { "scripts": { "lint:zsh": "jj-kit-zsh-lint" } }
  ```

- **In CI, run it on a macOS runner**, since it exits 2 anywhere else; name the
  image, such as `macos-26`, so a new macOS can't change its findings unasked.
- **Exempt old code in the config** with
  `exempt <file> --except <rules> --issue <url>`, and take each line out with
  the issue it names.
- **Format the config as zsh**, by naming it in the `files` of
  `jj-kit-prettier-config`'s `createZshConfig`.
- **Delete** the repo's own copy of the linter, keeping only rules about that
  repo, which `LOCAL_RULE_FILES` loads.
- Its [README](../../packages/zsh-lint/README.md) has every rule, setting and
  exit code.

## Actions

- **Pin each action by full commit SHA, with its tag in a comment**, so the pin
  can't move and the version stays readable:

  ```yaml
  - uses: jjloneman/jj-kit/actions/<name>@<sha> # <name>@<version>
  ```

  - Each action has its own `<name>@<version>` tag and `CHANGELOG.md` (see
    [How the actions are versioned](../decisions/action-versions.md)).
  - **Renovate's built-in `github-actions` manager can't update these pins**, so
    extend the kit's preset, which turns that manager off for the kit's actions
    and updates the SHA and the comment together:

    ```json
    { "extends": ["github>jjloneman/jj-kit//renovate/actions"] }
    ```

  - **Only a pin in that form gets updates**, `@<sha> # <name>@<x.y.z>` on one
    line, quotes allowed; the preset turns the built-in manager off for every
    kit pin, so one with no comment, or a comment in another form, never moves.
  - **The comment's name must match the action in the path**: Renovate looks up
    the path's action and doesn't check the comment, so
    `setup@<sha> # pack-release@0.3.0` would get `setup`'s version under
    `pack-release`'s name.
  - **`jj-kit/pinned-uses` passes a kit pin only in that form**, and reports
    every other pin of a path in jj-kit's repo, since the preset turns the
    built-in manager off for each, in any case:
    - one whose comment names another action, or isn't an exact
      `<name>@<x.y.z>`, such as `# vX.Y.Z`, a tag the kit doesn't have;
    - a kit exact tag, `@vX.Y.Z`, even under its `lockfile` option;
    - one the preset's one-line match skips: a value with an anchor, a tag or an
      escape, on the line after `uses:`, or behind a quoted key;
    - a path in another case, or any path in the repo that isn't
      `jjloneman/jj-kit/actions/<name>` or
      `jjloneman/jj-kit/.github/workflows/<name>.yml`.
  - **A reusable workflow the kit offers is pinned the same way**, at job level,
    as
    `uses: jjloneman/jj-kit/.github/workflows/<name>.yml@<sha> # <name>@<version>`,
    and the preset updates it too; its steps are locked by jj-kit's own workflow
    lockfile, not the caller's.
    - Update to `jj-kit-eslint-config` 0.3.1 or later, or `jj-kit-eslint-plugin`
      0.4.0 or later on its own, before writing the pin, since an older
      `jj-kit/pinned-uses` reports every reusable workflow path in jj-kit's
      repo.
  - **Its updates come from the `custom.regex` manager**, with the package name
    `jjloneman/jj-kit` and the dep type `action`.
    - A `packageRules` entry keyed on `matchManagers: ["github-actions"]`
      doesn't reach them; key it on `matchDepTypes: ["action"]` instead, which
      both managers set, or give the kit's pins a rule of their own with
      `matchPackageNames: ["jjloneman/jj-kit"]`.
    - A repo that sets `enabledManagers` lists `custom.regex` in it, or the
      kit's pins get no updates and no warning.
  - The preset is read from jj-kit's `main`, unversioned, so a change to it
    reaches every consumer on Renovate's next run; so is the lockfile preset
    below.

- **A repo may lock its workflows too**, with GitHub's workflow lockfile,
  `.github/workflows/actions.lock`, as jj-kit does (see
  [How the actions' own dependencies are pinned](../decisions/action-pins.md)):
  - Install the CLI with `gh extension install github/gh-actions-lock`, then run
    `gh actions-lock --migrate-local-actions` and commit the lockfile and the
    rewritten workflows.
    - It rewrites a workflow's `./<path>` action that uses remote actions to
      `$/<path>`, which the runner reads from the running commit.
    - It rewrites a third-party SHA pin whose comment is a `vX.Y.Z` tag to that
      tag, and pins its SHA in the lockfile.
    - As of 2026-12-10, with `gh-actions-lock` v0.5.1, a first run leaves a kit
      pin, `@<sha> # <name>@<version>`, as it is, so the kit's preset still
      updates it, and locks the actions the kit's action uses through that SHA.
  - **Pass `--no-narrow` to every later run**, as `gh actions-lock --no-narrow`,
    and never rerun it plain.
    - It keeps a ref such as `@v4` as written, so write a new action at its
      exact tag, as `jj-kit/pinned-uses`' `lockfile` option requires.
    - A kit commit often carries several tags, some of them a package's, such as
      `@jjloneman/jj-kit-tsconfig@0.1.0`, and the lockfile records one of them
      as the pin's `ref`.
    - Run on 2026-12-10 with v0.5.1, a second plain run then rewrote the pin to
      `uses: jjloneman/jj-kit/actions/setup@@jjloneman/jj-kit-changesets-changelog@0.1.1`,
      a ref the tool itself reports the Actions backend rejects; `--no-narrow`
      left the pin as it was, and `--verify` passed.
  - Add a job that runs GitHub's verify action after a checkout, and make it a
    required check:

    ```yaml
    lockfile:
      name: 🔒 Actions lockfile
      permissions:
        contents: read
      runs-on: ubuntu-latest
      steps:
        - uses: actions/checkout@v7.0.1
          with:
            persist-credentials: false

        - uses: github/gh-actions-lock@verify/v0.5.1
    ```

  - Turn on `jj-kit/pinned-uses`' `lockfile` option for the workflows, as a
    config object after `createConfig(…)`:

    ```ts
    {
      files: [".github/workflows/*.{yml,yaml}"],
      rules: { "jj-kit/pinned-uses": ["error", { lockfile: true }] },
    }
    ```

  - **Extend the kit's lockfile preset too**, so a Renovate branch that bumps a
    kit pin regenerates the lockfile:

    ```json
    {
      "extends": [
        "github>jjloneman/jj-kit//renovate/actions",
        "github>jjloneman/jj-kit//renovate/actions-lockfile"
      ]
    }
    ```

    - Renovate's built-in `github-actions` manager regenerates the lockfile only
      for its own bumps, and the kit's pins update through `custom.regex`, so
      without it the verify job fails on each kit bump.
    - It reruns `gh actions-lock` as a post-upgrade task, once per branch, with
      the flags Renovate's own regeneration passes, `--no-narrow` among them,
      less `--json=findings`, and commits only the lockfile; in a repo with no
      lockfile, it writes nothing.
    - It installs the extension on every kit bump, lockfile or not, since a
      post-upgrade command runs with no shell to test for the file first.

  - **It needs a self-hosted Renovate, 44.249.1 or later**; before it, a branch
    whose first update isn't a kit pin, such as a group, skips the task.
  - **The runner's admin config sets:**
    - `allowedCommands` matching both of its commands, such as
      `"^gh extension install github/gh-actions-lock --force --pin v0\\.5\\.1$"`
      and
      `"^gh actions-lock --no-interactive --no-onboard --no-narrow --ignore-local-actions$"`;
    - a `GH_TOKEN` in `customEnvVariables`, since a post-upgrade command gets
      none of Renovate's own; it reaches every command Renovate runs, so give it
      read access only to the repos whose actions the workflows use, which for
      public actions is none at all;
    - `binarySource` `install`, the Renovate image's default, so Renovate
      installs `gh`; with `docker` or `global`, `gh` must already be on `PATH`.
  - **Opt in only once the runner allows the commands**: Renovate marks each
    command it may not run as an artifact error on the PR, and holds the PR
    while the release is under two hours old.
    - The hosted Mend app can't allow them, so a repo on it reruns
      `gh actions-lock --no-narrow` on each such branch by hand.
    - GitHub Enterprise Server isn't supported: `gh-actions-lock` v0.5.1's help
      says it isn't.
  - **A later `packageRules` entry that sets `postUpgradeTasks` for the kit's
    pins replaces the relock**, since Renovate doesn't merge the option.
  - **If the task fails partway**, such as when the extension's download fails,
    the branch keeps a stale lockfile until the PR is rebased from its checkbox,
    or `gh actions-lock --no-narrow` is rerun on it by hand.
  - The extension's tag, `v0.5.1`, moves with the verify action's above, by
    hand.

- **Run `setup` before the others**, after the checkout, so they find pnpm, Node
  26 and the workspace installed.
  - It installs only what the repo's lockfile lists, so the repo itself depends
    on `@changesets/cli` 3 or later, in its root's `dependencies` when the
    release job passes `install: root`.

### require-changeset

- **Replace the inline changeset job's steps** with the action, and keep the
  job's name if it's a required check:

  ```yaml
  changeset:
    name: 🦋 Changeset
    if: ${{ github.event_name == 'pull_request' }}
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@<sha> # v7.0.1
        with:
          fetch-depth: 0
          persist-credentials: false

      - uses: jjloneman/jj-kit/actions/setup@<sha> # setup@<version>
      - uses: jjloneman/jj-kit/actions/require-changeset@<sha> # require-changeset@<version>
  ```

- **`fetch-depth: 0` is required**; the action fails on a shallow checkout.
- **Once `changelog` names
  [jj-kit-changesets-changelog](#jj-kit-changesets-changelog), it also fails a
  changeset whose summary opens with a gitmoji or a bold label**, such as
  `✨ **scope:**` or `**Breaking:**`, which that formatter adds itself; there's
  nothing to set up.
- **To spare the version PR a checkout and install**, skip the job for it, as
  jj-kit's own `ci.yml` does; a skipped required job counts as passing.
- **A self-hosted Renovate** passes its login in `renovate-authors`, and a
  custom `branchPrefix` in `renovate-branches`.
- **A version PR opened with another token**, such as a GitHub App's, passes
  that token's login in `version-pr-authors`.
- **Delete** any copied changeset check or Renovate "ships" script.

### setup

- **Replace the repo's own setup steps**, or its local `.github/actions/setup`,
  with the action, right after the checkout:

  ```yaml
  steps:
    - uses: actions/checkout@<sha> # v7.0.1
      with:
        persist-credentials: false

    - uses: jjloneman/jj-kit/actions/setup@<sha> # setup@<version>
    - run: pnpm test
  ```

- **It reads pnpm's version from `packageManager`** in the root `package.json`,
  so it takes no pnpm input.
- **It installs Node 26 unless told otherwise.**
  - Only a job that tests the repo's own published code on an older Node passes
    `node-version`, such as `"24"` (see
    [Why the kit supports Node 26 only](../decisions/node-26-only.md)).
  - A repo whose `devEngines` refuses older Node, as jj-kit's does, can't run
    such a job.
- **It caches the pnpm store**, restoring it and saving it on a miss after the
  job's own steps ran.
  - **A job with write permissions or `id-token: write`, or one that builds
    what's published, passes `cache: false`**, such as both release jobs below.
  - It needs `setup` 0.2.0 or later; an older pin only warns about the unknown
    input and keeps the cache on.
  - A store saved by a job that ran every dev tool could otherwise reach the
    published build or the job that can push and publish, and as of
    `pnpm/action-setup` v6.1.1 there's no restore-only mode (see
    [Why the release builds without write access](../decisions/unprivileged-release-build.md)).
  - A job that can request an OIDC token gets a warning while the cache is on;
    one holding only `contents: write` doesn't, since nothing in its environment
    shows it.
- **It installs the whole workspace unless told otherwise.**
  - **`install: root` installs only the root's `dependencies`**, skipping
    devDependencies and every workspace package, for the release job below,
    which runs only the Changesets CLI.
  - Move `@changesets/cli`, and every package `.changeset/config.json` loads,
    such as a changelog package, into the root's `dependencies` first, with what
    those import at runtime and their peers; a private workspace root never
    publishes them.
  - Set `"format": false` in `.changeset/config.json`, or put the formatter it
    would run, such as Prettier and its plugins, in the root's `dependencies`
    too, since Changesets formats the CHANGELOGs it writes.
  - A miss otherwise fails only the release job on the release branch, so a
    workspace can run the same install in a PR job, as jj-kit's `ci.yml` does in
    `🚀 Release install`, then `changeset version` on a fabricated changeset.
    - Give that job the same checkout as the release job, so it fails where that
      one would.
  - `version-or-release` checks that `@changesets/cli` resolves from the repo
    root, and fails naming the root's `dependencies` when it doesn't.
  - It needs `setup` 0.2.0 or later, like `cache`.
  - It needs `cache: false` too, or `setup` fails: a store saved from it would
    hold only the root's `dependencies`, and every full install would then
    restore it under the lockfile's key and never save a fuller one.
  - A single-package repo that publishes keeps the default, since its
    `dependencies` ship.
- **Keep extra setup**, such as a browser install or a second lockfile, as a
  local step after this one.
- **Delete** the repo's own `.github/actions/setup` once every job uses the
  action.

### pack-release and version-or-release

- **They replace the release job's `changesets/action` step**, and any step that
  labels the version PR, as two jobs: `pack-release` in a job with no write
  access, then `version-or-release` in one that holds the permissions.
  - A step that sets inputs neither action passes on, such as `version-script`,
    `cwd`, `pr-draft`, `create-github-releases` or `push-git-tags`, keeps
    `changesets/action` for now.
  - **`build-script` replaces the build half of the old `publish-script`**, such
    as `pnpm build` for a `pnpm release` of `pnpm build && changeset publish`;
    `changesets/action/publish` runs the publish.

  ```yaml
  plan:
    if: ${{ github.ref == 'refs/heads/main' }}
    runs-on: ubuntu-latest
    permissions:
      contents: read
    outputs:
      next: ${{ steps.pack.outputs.next }}
      pack-dir-artifact-id: ${{ steps.pack.outputs.pack-dir-artifact-id }}
    steps:
      - uses: actions/checkout@<sha> # v7.0.1
        with:
          fetch-tags: true
          persist-credentials: false

      - uses: jjloneman/jj-kit/actions/setup@<sha> # setup@<version>
        with:
          cache: false

      - id: pack
        uses: jjloneman/jj-kit/actions/pack-release@<sha> # pack-release@<version>
        with:
          build-script: pnpm build

  release:
    needs: plan
    if: ${{ needs.plan.outputs.next != 'none' }}
    runs-on: ubuntu-latest
    permissions:
      contents: write
      id-token: write
      pull-requests: write
    steps:
      - uses: actions/checkout@<sha> # v7.0.1
        with:
          persist-credentials: false

      - uses: jjloneman/jj-kit/actions/setup@<sha> # setup@<version>
        with:
          cache: false
          install: root

      - uses: jjloneman/jj-kit/actions/version-or-release@<sha> # version-or-release@<version>
        with:
          assignee: <login>
          github-token: ${{ secrets.GITHUB_TOKEN }}
          next: ${{ needs.plan.outputs.next }}
          pack-dir-artifact-id: ${{ needs.plan.outputs.pack-dir-artifact-id }}
  ```

- **Give the plan job no write permission**: its build runs every dev
  dependency's code (see
  [Why the release builds without write access](../decisions/unprivileged-release-build.md)).
- **Pass `cache: false` to `setup` in both jobs**, as the [setup](#setup)
  section says.
- **Pass `install: root` in the release job alone**, which then links only the
  Changesets CLI's tree, not the dev tools; the plan job builds, so it keeps the
  whole install.
- **Fetch the tags in the plan job's checkout**, with `fetch-tags: true`.
  - Without them, Changesets asks `git ls-remote`, which fails in a private repo
    once `persist-credentials` is off, so every private package looks untagged
    and each run tries to tag it again.
- **In a private repo, give the release job's checkout `fetch-depth: 0`.**
  - On a shallow clone, `changeset version` runs `git fetch --deepen` to find
    the commit that added each changeset, and `changesets/action` v2.1.2 gives
    that fetch no credentials, so it fails and no version PR opens.
  - A public repo's fetch needs none, so a shallow checkout works there.
- **Pass `build-script` whenever anything publishes to npm**, or `"true"` when
  nothing needs building; left empty, `pack-release` fails rather than publish
  packages without their build output.
- **Drop any manual recovery for a merge that published nothing**: the next run
  with no releasing changeset pending publishes it.
- **The repo allows GitHub Actions to create pull requests**, in Settings →
  Actions → General, and has a `🚀 release` label.
- **Its version PR's CI run waits for an approval click** each release (see
  [Which token opens the version PR](../decisions/version-pr-token.md)).

### owner-approval

- **Add a workflow of its own**, such as `.github/workflows/owner-approval.yml`,
  so a review reruns only this check, never the repo's CI (see
  [Why the version PR waits for the owner's approval](../decisions/version-pr-owner-approval.md)):

  ```yaml
  name: 🔏 Owner approval

  on:
    pull_request: {}
    pull_request_review:
      types: [dismissed, submitted]

  permissions: {}

  jobs:
    owner-approval:
      name: 🔏 Owner approval
      if: >-
        ${{ github.event.pull_request.head.repo.full_name == github.repository
        && github.event.pull_request.head.ref == 'changeset-release/main' }}
      permissions:
        pull-requests: read
      runs-on: ubuntu-latest
      timeout-minutes: 5
      steps:
        - uses: actions/setup-node@<sha> # v7.2.0
          with:
            node-version: "26"
            package-manager-cache: false

        - uses: jjloneman/jj-kit/actions/owner-approval@<sha> # owner-approval@<version>
          with:
            approver-id: <user ID>
            approver-login: <login>
            version-branch: changeset-release/main
  ```

- **`approver-id` is the approver's user ID**, as
  `gh api users/<login> --jq .id` prints it, never derived from the repo's
  owner, so a transfer can't change who approves.
- **The `if:` spares other PRs the Node install**; the action passes them on its
  own too, so a job without it still works.
  - Keep the branch in the `if:` and `version-branch` the same: a PR the `if:`
    skips counts as passing.
  - From `owner-approval@0.1.1`, the action ignores letter case, as the `if:`'s
    `==` does, so a PR from `Changeset-Release/main` needs the approval too;
    0.1.0 compares exactly and passes that PR unapproved.
- **It needs no checkout or install**, only Node 26 on `PATH`; the kit's `setup`
  after a checkout works too.
- **It runs on `pull_request` and `pull_request_review` only**, and fails on any
  other event, such as `pull_request_target` or `merge_group`.
- **Make the job's name a required check** in the ruleset that protects the
  default branch, with no bypass actors, so no merge gets past it.
  - Add it once the workflow is on the default branch, since a PR opened before
    then has no run of it until its next push.
- **Each release then takes two of the approver's acts:** approve the version
  PR's waiting workflow runs, as before, and approve the PR itself with a
  review, again after every push to it.
- **A private repo's job needs `pull-requests: read`**, or the version PR's
  check fails on a `403` or `404`; other PRs make no request.

### pr-title

- **Add a workflow of its own**, such as `.github/workflows/pr-title.yml`, so a
  new title reruns only this check (see
  [How commit messages are checked](../decisions/commit-message-check.md)):

  ```yaml
  name: 🏷️ PR title

  on:
    pull_request:
      types: [edited, opened, reopened, synchronize]

  permissions: {}

  jobs:
    pr-title:
      name: 🏷️ PR title
      permissions:
        contents: read
        pull-requests: read
      runs-on: ubuntu-latest
      timeout-minutes: 5
      steps:
        - uses: actions/checkout@<sha> # v7.0.1
          with:
            persist-credentials: false
            sparse-checkout: package.json
            sparse-checkout-cone-mode: false

        - uses: actions/setup-node@<sha> # v7.2.0
          with:
            node-version: "26"
            package-manager-cache: false

        - uses: jjloneman/jj-kit/actions/pr-title@<sha> # pr-title@<version>
  ```

- **Keep all four event types:** `edited` checks a new title, and `synchronize`
  gives each push the result a required check needs.
- **Give the job no `if:` and no `concurrency` group.** GitHub sends `edited`
  for a description too, and a job skipped then counts as passing a title that
  had failed.
- **It reads the same settings as the hook**, from
  [the root `package.json`](#jj-kit-git-hooks), and needs no install; it fails
  when the checkout leaves that file out.
- **Renovate's titles pass** when its config gives them the repo's own shape,
  such as `chore(deps): ⬆️ …`, and the repo's `types`, if they set `chore`, keep
  ⬆️; for a bot whose titles can't, name its login in `skip-authors`.
- **Set the repo to squash with the PR's title**, in Settings → General → Pull
  Requests, "Pull request title"; by default a PR with one commit takes that
  commit's subject, which this doesn't check.
- **Make the job's name a required check** in the ruleset that protects the
  default branch, once the workflow is there; a PR opened before then has no run
  of it until its next push or edit.

## Reusable workflows

- **Call each at job level, pinned by SHA with its tag in a comment**, as the
  actions are, which `jj-kit/pinned-uses` and the preset above read.
- **Its steps run at the commits jj-kit's own workflow lockfile records**, since
  a reusable workflow's dependencies are covered by the lockfile of the repo
  that defines it, so the caller's own lockfile, if any, needn't pin them.

### scorecard

- **Replace a copied Scorecard workflow with a caller of the kit's**, named
  `.github/workflows/scorecard.yml`, since `jj-kit-readme-badges` shows the
  Scorecard badge only when that file exists, and in a published package's row
  only with `"scorecard": true` in its `jj-kit.badges` too:

  ```yaml
  name: 🛡️ Scorecard

  on:
    push:
      branches: [main]
    schedule:
      - cron: 15 14 * * 0

  permissions: {}

  jobs:
    scorecard:
      name: 🛡️ Scorecard
      permissions:
        id-token: write
        security-events: write
      uses: jjloneman/jj-kit/.github/workflows/scorecard.yml@<sha> # scorecard@<version>
  ```

- **Update the kit's lint packages first**, to `jj-kit-eslint-config` 0.3.1 or
  later, or `jj-kit-eslint-plugin` 0.4.0 or later on its own, the first whose
  `jj-kit/pinned-uses` passes the pin.
  - From `jj-kit-eslint-config` 0.2.0, that also turns on
    `jj-kit/max-comment-length`; [its section](#jj-kit-eslint-config) says what
    it reports and how to leave it off at first.
- **Replace `main` with the repo's default branch**: the called job runs only
  there, since Scorecard publishes from the default branch alone.
- **Grant exactly those two permissions**, since a called workflow can only
  lower the caller's token permissions: `id-token: write` signs the published
  result, and `security-events: write` uploads the SARIF to code scanning.
- **The called workflow sets its own `concurrency` group**,
  `scorecard-${{ github.ref }}`, so the caller needs none; a caller's own
  workflow-level group must not match it, in any letter case, such as a caller
  named `Scorecard` with `${{ github.workflow }}-${{ github.ref }}`, or the
  called run would cancel the caller's run.
- **Never pin it `@main`**, which `jj-kit/pinned-uses` refuses, and which would
  run unreleased changes with no changelog.
- **For public repos only**: api.scorecard.dev serves public repos only, and the
  workflow takes no inputs.
- **The publish API checks the called file, not the caller**, so the caller may
  hold anything else the repo needs, but the called job fails when the API
  rejects the result.
- **The scorecard-action's image is pinned by tag only**,
  `ghcr.io/ossf/scorecard-action:<tag>`, which no lockfile pins, as
  [How the actions' own dependencies are pinned](../decisions/action-pins.md)
  accepts for jj-kit.
- **A replaced copy's code-scanning analysis may stay**, with its open alerts,
  since the SARIF's category follows the workflow and job; delete a stale one
  from the repo's code-scanning settings.

[#45]: https://github.com/jjloneman/jj-kit/issues/45
[#283]: https://github.com/jjloneman/jj-kit/issues/283
[#285]: https://github.com/jjloneman/jj-kit/issues/285
[#296]: https://github.com/jjloneman/jj-kit/issues/296
[#311]: https://github.com/jjloneman/jj-kit/issues/311
