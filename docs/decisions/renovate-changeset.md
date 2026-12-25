---
type: Decision
title: "How a shipping Renovate PR gets its changeset"
description:
  "A Renovate post-upgrade task in jj-kit's `renovate.json5` runs
  `require-changeset`'s own analysis on the branch's uncommitted updates and
  writes a patch changeset for each package or action it ships, or an empty one
  when only that is needed, into Renovate's own commit, so `🦋 Changeset` passes
  with no commit from the owner."
tags:
  - actions
  - changesets
  - ci
  - pnpm
  - pull-requests
  - renovate
  - reusable-workflows
  - semver
  - supply-chain
  - yaml
sources:
  - id: renovate-allowed-commands
    resource: https://docs.renovatebot.com/self-hosted-configuration/#allowedcommands
    title: Renovate, the allowedCommands option
  - id: renovate-branch-45
    resource: https://github.com/renovatebot/renovate/blob/45.38.0/lib/workers/repository/update/branch/index.ts
    title: Renovate 45.38.0, how a branch is updated and an artifact error shown
  - id: renovate-containerbase
    resource: https://github.com/renovatebot/renovate/blob/44.251.0/lib/util/exec/containerbase.ts
    title: Renovate 44.251.0, the tools Containerbase installs
  - id: renovate-exec
    resource: https://github.com/renovatebot/renovate/blob/44.251.0/lib/util/exec/common.ts
    title: Renovate 44.251.0, how a command runs
  - id: renovate-options
    resource: https://github.com/renovatebot/renovate/blob/44.251.0/lib/config/options/index.ts
    title: Renovate 44.251.0, the config options' definitions
  - id: renovate-post-upgrade
    resource: https://github.com/renovatebot/renovate/blob/44.251.0/lib/workers/repository/update/branch/execute-post-upgrade-commands.ts
    title: Renovate 44.251.0, the post-upgrade task executor
  - id: renovate-post-upgrade-45
    resource: https://github.com/renovatebot/renovate/blob/45.38.0/lib/workers/repository/update/branch/execute-post-upgrade-commands.ts
    title: Renovate 45.38.0, the post-upgrade task executor
  - id: renovate-post-upgrade-tasks
    resource: https://docs.renovatebot.com/configuration-options/#postupgradetasks
    title: Renovate, the postUpgradeTasks option
  - id: renovate-regex-manager
    resource: https://docs.renovatebot.com/modules/manager/regex/
    title: Renovate, the regex custom manager
  - id: yaml-cli
    resource: https://github.com/eemeli/yaml/blob/v2.9.1/src/cli.ts
    title: The yaml package's command-line tool, at 2.9.1
status: stable
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-24T19:36:52Z" }
verified:
  - { by: "human:jjloneman", at: "2026-12-14T18:33:55Z" }
  - { by: "human:jjloneman", at: "2026-12-24T19:10:48Z" }
  - { by: "human:jjloneman", at: "2026-12-25T04:25:22Z" }
---

# How a shipping Renovate PR gets its changeset

- `🦋 Changeset` fails a Renovate PR that ships a change to a package or action
  until a changeset releases each one (see
  [Why every PR adds a changeset](changeset-every-pr.md)).
- jj-kit's weekly `📦 npm patch and minor` group usually ships something, since
  `jj-kit-eslint-config`'s runtime dependencies come from the catalog, and a pin
  bump in an `actions/*/action.yml` ships that action.
- A changeset the owner pushes is a commit Renovate didn't make, so Renovate
  stops updating the branch, and a rebase from the Dependency Dashboard drops
  it.

## Decision

- **As of 2026-12-13,** from `renovate.json5`,
  `actions/require-changeset/src/writer.ts` and Renovate 44.251.0's source, the
  version the owner's central Renovate runner ran then; it ran 45.38.0 as of
  2026-12-24, and a claim checked on that version says so.
- **A `postUpgradeTasks` command in jj-kit's own `renovate.json5` writes it**,
  with `executionMode: "branch"`, so it runs once per branch:
  `node actions/require-changeset/src/write-changeset.ts {{{branchName}}} {{{depName}}}`.
  - Renovate runs it after writing the updated files and before its commit, with
    the base branch checked out, and commits a file it adds when the file
    matches `fileFilters`, here
    `.changeset/renovate-*.md`[^renovate-post-upgrade].
  - So the changeset is in Renovate's own commit: CI runs once and sees it,
    Renovate keeps the branch as its own, and each rebase reruns the task on a
    fresh checkout of the base, writing it again.
  - In branch mode, `{{{depName}}}` is every update's name joined by spaces,
    each once and none empty in 45.38.0[^renovate-post-upgrade-45]; with no
    shell, Renovate splits the command with `shlex`[^renovate-exec].
  - **Rejected: a workflow on `renovate/**` branches that commits the
    changeset**: a push with `GITHUB_TOKEN` starts no workflow, so the check
    never reruns without a new App or token secret; it runs a write token on a
    Renovate branch; and Renovate rebases away its commit unless its author is
    in `gitIgnoredAuthors`, costing two CI runs a week.
  - **Rejected: a preset in `renovate/` for consumers**, since the command runs
    a path only jj-kit's checkout has; a consumer would need the script
    published as a bin, a change of its own.
- **The script reuses `require-changeset`'s analysis**, `analyzeRenovateChange`,
  so the check's verdict stays the one source of what ships.
  - It snapshots the working tree as a tree object through an index of its own,
    seeded from `HEAD`, so a file Renovate adds counts, a tracked file
    `.gitignore` matches stays, and neither the real index nor a ref moves.
  - It compares that tree with `HEAD`, as the check compares the branch with its
    merge base.
  - **Rejected: `git stash create` for the snapshot**, which skips untracked
    files.
- **It writes a `patch` for each package or action the branch ships**, sorted,
  with the summary `Update <dependencies>.`, naming each dependency once, in
  order, or `Update dependencies.` with none.
  - The summary names every dependency the branch updates, so a package's
    changelog may list a dev dependency or another package's dependency; a
    branch's names, from Renovate's template, don't say which package each
    reaches.
  - An empty changeset when the branch ships nothing but changes a file that
    needs one, and none when it needs none, such as a lockfile-only branch.
  - **A file outside every package's folder ships with the package that claims
    it** in its manifest, as `"jj-kit": { "ships": [<file>] }`, such as a
    reusable workflow's `.github/workflows/<name>.yml` and its
    `workflows/<name>` package ([#212]).
    - Only a package the head's workspace lists can claim, so the name is one
      Changesets knows; a file two packages claim fails the analysis, and so
      does a claimed path the head doesn't have, so a typo can't map nothing.
    - A claim in the root manifest fails too, since the root is no workspace
      package, and so does a claim of a file inside a package's folder, which
      that package already ships; a leading `./` is read as the workspace's
      globs are.
    - A file whose claim the branch drops, such as one it deletes with its
      claim, needs an empty changeset, as a file deleted from a package does,
      unless the branch deletes the package too.
    - A file an unversioned package claims needs an empty changeset, as any
      other such file does.
    - Run on 2026-12-14 in a scratch repo, the script wrote a `patch` for a
      private `workflows/scorecard` package when a branch bumped a step in the
      `.github/workflows/scorecard.yml` it claims, and `changeset status` listed
      that bump.
    - **A change to `.github/workflows/actions.lock` alone ships nothing**, even
      though it locks a claimed workflow's steps: Renovate's bumps change the
      workflow and the lockfile together, so they already ship, and a lone
      relock, such as after a moved tag, ships with the workflow's next release.
    - **Rejected: an empty changeset or a release for a lock-only change**,
      which would make every relock a PR of its own to judge.
    - **Rejected: mapping by path, `.github/workflows/<name>.yml` to
      `workflows/<name>`**, which would ship any workflow sharing a package's
      name.
  - **Rejected: more than `patch` for a major update**: the level is a SemVer
    judgment the owner makes on that PR, and editing the changeset there makes
    the branch theirs, as before.
- **The file is
  `.changeset/renovate-<branch slug>-<12 digits of the base SHA>.md`.**
  - The base's SHA keeps a changeset still pending from an earlier PR on the
    same branch name from being overwritten; the script fails rather than
    overwrite a file the base has.
  - It first removes any untracked `.changeset/renovate-*.md`, and any partial
    copy of one, which a run that stopped before committing, such as on an
    artifact error, would otherwise leave for the next branch to commit or for
    the snapshot to count.
  - It writes to a name the filter doesn't match and renames it last, so a
    failure partway leaves nothing to commit.
  - **Rejected: one fixed name, `.changeset/renovate.md`**, which a later PR on
    the same branch would overwrite while it's still pending.
- **`installTools` installs Node and pnpm**, rather than rely on what Renovate's
  image has; the script fails on Node before 26 or pnpm before 10.26.
  - Their versions come from the branch's constraints, which only an update in a
    `package.json` carries, so a catalog-only or `action.yml` branch gets the
    newest stable of each.
  - **Rejected: Renovate's own Node**: its Dockerfile installs Node 24.22.3 at
    44.251.0, though whether that is the `node` its final image runs is assumed,
    not checked.
- **YAML is read by the `yaml` package's CLI, at an exact version, through
  `pnpm dlx`**, as `--json --merge --strict`, since Containerbase installs no
  `yq`[^renovate-containerbase][^yaml-cli]; it was `yaml@2.9.1` as of
  2026-12-13.
  - Its list of documents reads as the one document, or `null` for none, as `yq`
    reads it; more than one fails.
  - A differential probe found them equal on `pnpm-workspace.yaml`, empty and
    comment-only files, `---`, merge keys and two documents; where they still
    differ, such as duplicate keys, `.inf` or a 20-digit integer, one side
    fails, so the result is no changeset or a failed check, never a release the
    check didn't ask for.
  - The version is the `YAML_CLI` constant in `writer.ts`, which a regex custom
    manager in `renovate.json5` keeps current[^renovate-regex-manager], with the
    npm datasource and npm versioning, under the defaults' 7-day wait.
    - It matches an exact `x.y.z` only, so a range or tag written there stops
      matching rather than being misread.
    - Renovate says nothing when a regex manager matches no file or no line, so
      `yaml-cli-pin.test.ts` checks that the manager's file pattern names
      `writer.ts` and that its match string matches there once.
    - `customManagers` is mergeable[^renovate-options], so it adds to the
      `renovate/actions` preset's manager rather than replacing it.
    - As of 2026-12-13, no group in the runner's shared defaults or in
      `renovate.json5` matches it, so each bump is a PR of its own.
    - `writer.ts` is in the action's pack, so a bump's own task writes a
      `require-changeset` patch, as for any file the action ships.
    - The probe above ran on 2.9.1 only; a bump PR's own run of the task reads
      jj-kit's `pnpm-workspace.yaml` through the new version, and its CI checks
      the answer through `yq`, but the probe's other inputs aren't rerun, so a
      major needs the probe rerun by hand.
    - **Rejected: a `yaml` dev dependency in the root `package.json`, read by
      the writer at run time**: its bump would land in the npm group, which
      ships nothing, so the writer would change with no `require-changeset`
      release; nothing imports it, and the writer would fail on a missing or
      unreadable manifest.
    - **Rejected: a generic manager reading a `// renovate:` comment above any
      pinned constant**: it survives a rename, but it's more machinery than one
      constant needs.
    - **Rejected: the catalog in `pnpm-workspace.yaml`**, which the writer would
      have to parse as YAML to learn which YAML parser to run.
  - **Rejected: installing `yq` in the task**, a binary download outside npm's
    lockfile and the 7-day floor.
  - **Rejected: `pnpm install` in the task to import `yaml`**, which installs
    every dependency of the bumped lockfile to read one file.
- **The runner's `allowedCommands` must allow the command**, matched after the
  templates fill in[^renovate-allowed-commands], such as
  `^node actions/require-changeset/src/write-changeset\.ts renovate/[a-zA-Z0-9][a-zA-Z0-9._-]*(?: [a-zA-Z0-9@][a-zA-Z0-9@._/-]*)* ?$`;
  that list lives in the runner, outside jj-kit, and has allowed the command
  since 2026-12-23.
  - It takes only plain names, so nothing that reads as an option or as shell
    syntax matches; a name with another character, such as `+` or `~`, is
    refused until the pattern takes it.
  - The last ` ?` takes the space a branch with no `depName` at all, such as
    lock file maintenance, leaves after its name in
    45.38.0[^renovate-post-upgrade-45].
  - **Rejected: `renovate/\S+( \S*)*$` for the names**, this record's example
    until 2026-12-24, which also matches `a;b`, `$(id)` and `--flag`.

## Why

- The changeset lands in the one commit Renovate makes, so CI, Renovate's own
  rebases and the check all see the same branch.
- Reusing the analysis means the writer and the check can't disagree on what
  ships, short of the YAML readers above.

## Consequences

- **A shipping Renovate PR whose command the runner doesn't allow** gets an "⚠️
  Artifact update problem" comment and fails `🦋 Changeset`, so the command here
  and the runner's pattern change together.
  - The runner's first two PRs, [#264] and [#265], failed that way on 2026-12-23
    until the runner allowed the command and rebuilt them, and then passed.
  - After the pattern is corrected, the PR's rebase/retry box must be ticked: on
    its own, Renovate 45.38.0 retries only when a package file needs updating or
    the branch conflicts[^renovate-branch-45].
- **`postUpgradeTasks` replaces, never merges**: a `packageRules` entry that
  sets one, in the runner's defaults or a preset, replaces this one for the
  updates it matches; the runner's defaults set none as of 2026-12-13.
  - jj-kit's own okf-tools rule sets one, which runs `okf init` too, so it
    repeats this command and its file filter ([#252]; see
    [How jj-kit's own Renovate config is shaped](renovate-config.md)).
  - `renovate-tasks.test.ts` pins both tasks, so changing one alone fails.
- **The command runs with the runner's `customEnvVariables`**, and `pnpm dlx`
  fetches a registry package pinned by version, not by integrity.
- **At task time the tree holds Renovate's changed files**, not a file it adds
  or deletes; jj-kit's managers do neither.
  - The snapshot also counts any other untracked file not ignored, such as one a
    tool left, which Renovate won't commit.
- **A Renovate PR already open** gets its changeset only once Renovate rebases
  it.
- `require-changeset`'s own messages still tell a consumer to add the changeset
  by hand, since the script runs only in jj-kit.

## Links

- [#159], which adds the task.
- [#153], which set the runner's login on `require-changeset`.
- [#199], which lets Renovate update the `yaml` CLI's version.
- [#271], which records that the runner allows the command.
- [#252], which gives okf-tools' PR a task that repeats the command.

[^renovate-allowed-commands]:
    `allowedCommands` is a list of regular expressions a post-upgrade command
    must match, set only in the self-hosted config.

[^renovate-branch-45]:
    Its comment for an artifact error lists when Renovate retries the branch.

[^renovate-containerbase]:
    Its tool list has `node`, `pnpm`, `gh` and `mise`, but no `yq`.

[^renovate-exec]:
    Without a shell, a command is split with `shlex` before it runs.

[^renovate-options]: `customManagers` is defined with `mergeable: true`.

[^renovate-post-upgrade]:
    It collects the new, modified and renamed files git reports, keeping those
    `fileFilters` match.

[^renovate-post-upgrade-45]:
    It joins the updates' unique, non-empty names, and leaves the name undefined
    when there are none.

[^renovate-regex-manager]:
    A regex manager needs `managerFilePatterns`, `matchStrings` capturing
    `currentValue`, a name and a datasource, and defaults to `semver-coerced`
    versioning unless one is set.

[^yaml-cli]:
    `yaml --json` prints JSON, `--merge` reads `<<` keys and `--strict` stops on
    errors.

[#153]: https://github.com/jjloneman/jj-kit/issues/153
[#159]: https://github.com/jjloneman/jj-kit/issues/159
[#199]: https://github.com/jjloneman/jj-kit/issues/199
[#212]: https://github.com/jjloneman/jj-kit/issues/212
[#252]: https://github.com/jjloneman/jj-kit/issues/252
[#264]: https://github.com/jjloneman/jj-kit/pull/264
[#265]: https://github.com/jjloneman/jj-kit/pull/265
[#271]: https://github.com/jjloneman/jj-kit/issues/271
