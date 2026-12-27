---
type: Decision
title: "How commit messages are checked"
description:
  "One small checker holds commit messages to `<type>(<scope>): <emoji>
  <subject>`, with each type's own emojis, a required scope and a lowercase
  subject; the `jj-kit-commit-msg` hook runs it on each commit and the
  `pr-title` action on each PR's title, and a repo sets its scopes and types in
  `package.json`."
tags:
  - actions
  - ci
  - commit-msg
  - commits
  - consumers
  - git-hooks
  - gitmoji
  - jj-kit-git-hooks
  - pull-requests
  - rulesets
status: stable
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-27T14:08:35Z" }
verified: { by: "human:jjloneman", at: "2026-12-27T15:26:24Z" }
---

# How commit messages are checked

- Every repo of the owner's writes `<type>(<scope>): <emoji> <subject>`, with
  one set of emojis per type and a lowercase subject, and nothing checked it.
- A personal project's first four commits landed on `main` with no scope and
  capitalized subjects, three with the wrong emoji, and changing them later
  means rewriting history ([#279]).
- `jj-kit-changesets-changelog` copies each commit's emoji into the changelog,
  so a wrong one shows up there again.

## Decision

- **As of 2026-12-27,** from `packages/git-hooks/src/`, `actions/pr-title/` and
  `.github/workflows/pr-title.yml`.
- **One checker, `packages/git-hooks/src/commit-message.ts`, runs in two
  places:**
  - `jj-kit-commit-msg`, a command each repo's `commit-msg` hook runs, on the
    whole message;
  - `pr-title`, an action, on a PR's title, since a squash merge makes the title
    the commit and no hook runs on GitHub.
  - **Rejected: leaving it to review,** which let the four commits through.
- **It's the kit's own code, not commitlint.** A run of `@commitlint/cli` 21.3.0
  with its conventional config on 2026-12-27 passed `feat(x): 🧰 Add a thing`:
  it knows no emojis per type, and the emoji hides the capital from its casing
  rule.
  - **Rejected: commitlint with a kit plugin,** since both rules would still be
    the kit's to write, on top of 48 installed packages, and the action couldn't
    run it without an install.
- **It reports every problem at once and fixes none.**
  - **Rejected: a hook that rewrites the message,** which commits words nobody
    read.
- **The scope is required**, and is one of the repo's own when it lists them.
  - **Rejected: reading scopes from the workspace's folders,** since areas such
    as `repo` and `ci` need a list anyway, and two sources make a refusal harder
    to explain. jj-kit lists its own, and a test fails when a folder is missing.
- **An emoji that needs U+FE0F to show in color must have it**, such as 🏗️ and
  ☁️; ⚡ and ⏪ show in color without it and pass either way.
  - Every commit on `main` in seven of the owner's repos already had it on
    2026-12-27.
  - **Rejected: taking the bare form,** which GitHub may show as a black symbol,
    and which the changelog copies as typed.
- **The body is checked too, by the hook alone**: a blank line, `-` bullets,
  then any trailers.

### Settings

- **They live in the root `package.json`, under `jj-kit.commits`**, beside the
  kit's other settings: `scopes` lists the repo's scopes, and `types` changes a
  type's emojis, adds a type or, with an empty list, drops one.
  - `types` goes beyond what [#279] asked, since two of the owner's public repos
    already differ from the default table.
  - With no settings, `AGENTS.md`'s table and any lowercase scope apply; a
    setting of the wrong shape fails the check, naming it.
- **Some of what tools write passes whatever the settings say:** Renovate's
  `actions`, `deps` and `deps-dev` scopes and its ` [SECURITY]` ending, the
  version PR's `chore(release): 🚀 …`, and okf-tools'
  `docs(<folder>): 📝 verify …` commits.
  - Renovate's ⬆️ isn't among them: a repo that sets `chore` in `types` keeps ⬆️
    in its list, or every `chore(deps): ⬆️ …` title fails.

### What each one lets through

- **The hook skips messages the user didn't write:** `fixup!`, `squash!` and
  `amend!`, git's `Merge …`, `Revert "…"` and `Reapply "…"`, and a merge, a
  cherry-pick or a revert being finished, which it knows by `MERGE_HEAD`,
  `CHERRY_PICK_HEAD` or `REVERT_HEAD`.
  - On git 2.98.0, git runs no `commit-msg` hook for a plain `git revert`,
    `git cherry-pick` or rebase, checked on 2026-12-27.
- **A PR title skips none of those**, since it becomes the commit on `main`: a
  revert is titled `revert(<scope>): ⏪️ …`.
  - **Rejected: skipping Renovate's and the version PR's titles,** which pass
    the rules, and whose emojis the changelog reads too.
  - `skip-authors`, empty by default, is for a bot whose titles can't pass, such
    as one naming a package with a capital.

### The action

- **`pr-title` imports the checker from `packages/git-hooks/src/`** by relative
  path, and depends on that package as `workspace:*`, so a release of it
  releases the action too (see
  [How the actions are versioned](action-versions.md)).
  - What it imports uses only Node's built-ins, since a consumer's runner has
    the kit's source and no `node_modules`; a test follows the imports.
  - **Rejected: a copy held by an agreement test,** as `require-changeset` holds
    the changelog's emoji pattern: that's one regex, and this is a whole
    checker.
  - **Rejected: the checker in `actions/lib`,** where a fix wouldn't release the
    npm package.
  - **Rejected: an npm package for the checker alone,** one more to publish and
    pin, to spare the action a release when only another hook changes.
- **It has a workflow of its own**, on `opened`, `edited`, `reopened` and
  `synchronize`, so a new title reruns this check and never the whole CI.
  - It reads the title from the API, not the event, so "Re-run jobs" on an old
    run judges the title as it is now.
  - Its job has no `if:`, since GitHub also sends `edited` for a description,
    and a skipped job counts as passing, which would let a failed title through.
  - It has no `concurrency` group either, since a canceled run could be the
    newest one a required check reads.
  - **Rejected: running the command in each repo's CI,** a full install on every
    edit, in a job each repo copies.
  - **Rejected: a reusable workflow,** since the caller must list `edited`
    itself, and the check's name becomes `<caller job> / <job>`.
- **It fails closed**: an API error, a broken setting or a checkout without the
  root `package.json` fails the check.
  - It looks for that file rather than `.git`, since a sparse checkout can leave
    the file out, and the default settings would then pass any scope.
  - So a repo with no root `package.json` can't use the action.
- **`🏷️ PR title` is a required check** in `.github/rulesets/main.json`.

## Why

- A wrong subject is one edit to fix before it lands, and a rewrite of `main`
  after.
- One checker means the hook and CI can't disagree about a rule at the same
  version.

## Consequences

- Every `jj-kit-git-hooks` release also releases `pr-title`, whether or not the
  checker changed.
- A repo's hook and action can disagree until both are updated.
- Nothing checks the commit that lands: whoever merges can still edit the title
  in GitHub's merge box, and a repo whose squash title comes from a lone commit
  gets that commit's.
- A new package, action or workflow in jj-kit adds its name to the root
  `package.json`'s scopes.
- A line starting with `#` in a `git commit -m` message, which git keeps, isn't
  checked, since the hook drops comments as git does for an edited message.
- A closing paragraph whose every line reads `Word: text`, such as `Note: …`,
  passes as trailers, since its shape alone can't tell them apart.
  - **Rejected: a list of known trailers,** which would refuse a real one it
    doesn't name.

## Links

- [#279], which asked for the check and settled this.
- [#311], which has `jj-kit-doctor` report a missing `commit-msg` hook.

[#279]: https://github.com/jjloneman/jj-kit/issues/279
[#311]: https://github.com/jjloneman/jj-kit/issues/311
