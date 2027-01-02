---
type: Decision
title: "How jj-kit's own Renovate config is shaped"
description:
  "jj-kit's root `renovate.json5` holds only what differs from the owner's
  central Renovate runner's shared defaults, namely the `📦 dependencies` label,
  one group for every npm patch and minor update but okf-tools', in-range-only
  updates for four runtime dependencies that follow another package's range,
  okf-tools' workflow pins left to `okf init`, which Renovate runs on okf-tools'
  own PR, `typescript` held under 6.1, custom managers for the `yaml` CLI
  version the changeset writer runs and for what `create-jj-kit` starts a repo
  on, and the post-upgrade task that writes a shipping PR's changeset; `ci.yml`
  passes the runner's App login to `require-changeset`."
tags:
  - approvals
  - catalog
  - changesets
  - ci
  - okf-tools
  - peer-dependencies
  - pinning
  - regex
  - renovate
  - typescript
sources:
  - id: github-unattributed-approval
    resource: https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets#additional-approval-for-unattributed-copilot-pull-requests
    title: GitHub, additional approval for unattributed Copilot pull requests
  - id: renovate-allowed-versions
    resource: https://docs.renovatebot.com/configuration-options/#packagerulesallowedversions
    title: Renovate, the allowedVersions option
  - id: renovate-branch-45
    resource: https://github.com/renovatebot/renovate/blob/45.38.0/lib/workers/repository/update/branch/index.ts
    title: Renovate 45.38.0, how a branch is updated and an artifact error shown
  - id: renovate-labels
    resource: https://docs.renovatebot.com/configuration-options/#labels
    title: Renovate, the labels option
  - id: renovate-match-file-names
    resource: https://docs.renovatebot.com/configuration-options/#packagerulesmatchfilenames
    title: Renovate, the matchFileNames option
  - id: renovate-npm-dep-types
    resource: https://docs.renovatebot.com/modules/manager/npm/#dependency-types
    title: Renovate, the npm manager's dependency types
  - id: renovate-package-rules
    resource: https://docs.renovatebot.com/configuration-options/#packagerules
    title: Renovate, the packageRules option
  - id: renovate-range-strategy
    resource: https://docs.renovatebot.com/configuration-options/#rangestrategy
    title: Renovate, the rangeStrategy option
  - id: scorecard-dependency-update-tool
    resource: https://github.com/ossf/scorecard/blob/main/checks/raw/dependency_update_tool.go
    title: OpenSSF Scorecard, the Dependency-Update-Tool check
status: stable
generated: { by: "claude-code/claude-opus-5-6", at: "2027-01-01T18:34:51Z" }
verified:
  - { by: "human:jjloneman", at: "2026-12-13T19:00:22Z" }
  - { by: "human:jjloneman", at: "2026-12-16T16:16:00Z" }
  - { by: "human:jjloneman", at: "2026-12-24T18:05:02Z" }
  - { by: "human:jjloneman", at: "2026-12-24T19:10:48Z" }
  - { by: "human:jjloneman", at: "2026-12-25T04:25:22Z" }
  - { by: "human:jjloneman", at: "2026-12-25T10:57:33Z" }
  - { by: "human:jjloneman", at: "2027-01-02T04:01:38Z" }
---

# How jj-kit's own Renovate config is shaped

- jj-kit gets its dependency updates from the owner's central self-hosted
  Renovate runner, a personal project that runs as the `jjloneman-renovate`
  GitHub App, so its PRs come from `jjloneman-renovate[bot]` on `renovate/*`
  branches.
- The runner's shared defaults extend `config:recommended` and the kit's own
  `renovate/actions` preset, and set the label, schedule, 7-day wait, commit
  style and groups every repo it covers gets; a repo's own config merges over
  them.
- Before [#153], two things didn't fit jj-kit: `🦋 Changeset` didn't know the
  runner's login, and the defaults' label, grouping and `typescript` updates
  were wrong for jj-kit.

## Decision

- **As of 2026-12-11,** from `renovate.json5` and `.github/workflows/ci.yml`,
  and two lookup dry runs with Renovate 44.251.0, the runner's version then,
  using the runner's shared defaults as the global config (`--platform=local`,
  run on 2026-12-10); a later run gives its own date.
- **`ci.yml` passes `renovate-authors: jjloneman-renovate[bot]` to
  `require-changeset`**, so the runner's PRs take its Renovate path; with the
  input's default, `renovate[bot]`, they took the normal path and failed without
  a changeset even when they shipped nothing.
  - Checked end to end in a scratch clone: a `renovate/` branch bumping only the
    `@types/node` catalog entry and the lockfile was skipped for
    `jjloneman-renovate[bot]` and failed for `renovate[bot]`, and one bumping
    `typescript-eslint` failed, naming `jj-kit-eslint-config`.
  - **Rejected: listing `renovate[bot]` too**: no App uses that login on jj-kit,
    and each listed login is one more author whose `renovate/**` branch may skip
    the changeset.
- **A root `renovate.json5` holds only what differs from the defaults**, and
  extends neither `config:recommended` nor the kit's preset again, since the
  defaults already do and repeating them would re-apply their rules over the
  defaults' own.
  - **Rejected: `.github/renovate.json5`**, which works the same and which
    Scorecard's Dependency-Update-Tool check also
    reads[^scorecard-dependency-update-tool]; the root is where a reader looks
    first.
- **`labels: ["📦 dependencies"]`**, since jj-kit's labels carry an emoji and
  the defaults' plain `dependencies` doesn't exist here; `labels` is
  non-mergeable[^renovate-labels], so it replaces the defaults' list.
  - **Rejected: `addLabels`**, which adds to the defaults' list, so every PR
    would still name the missing label.
- **One group, `📦 npm patch and minor`, for every npm patch and minor update**,
  wherever it's declared: the root `package.json`, the catalog in
  `pnpm-workspace.yaml` and `packages/*/package.json`.
  - The runner's root group covers only the root `package.json`, so with the
    defaults alone each catalog and package update gets a PR of its own, or its
    `config:recommended` monorepo group's ([#268]).
  - Run on 2026-12-24 at edc0de0, in lookup dry runs with Renovate 45.38.0, the
    runner's version: the 16 pending npm patch and minor updates take one branch
    with jj-kit's group and 12 without it: the root group's, one each for
    ESLint, `@stylistic`, typescript-eslint and Vitest, and seven for single
    packages.
  - A later matching rule overrides an earlier one's
    options[^renovate-package-rules], and a repo's own rules come after the
    runner's, so jj-kit's group wins over both.
  - Before 2026-12-23 the reason was another: the root group also named
    `pnpm-lock.yaml`, and so covered every npm update, since `matchFileNames`
    matches a dependency's lock file too[^renovate-match-file-names], but
    `config:recommended`'s monorepo groups won over it, for five npm PRs in one
    week.
    - From that day the runner's own rules won, and the group added only its
      name and branch until the root group was narrowed.
  - Majors stay out of it, so a major gets its own PR; a monorepo's major still
    travels together, such as `typescript-eslint` with
    `@typescript-eslint/utils`, and a 0.x minor, which SemVer lets break, still
    lands in the group.
  - Its commit scope is `deps`, as the runner's root group sets, since it mixes
    runtime and dev dependencies.
  - **Rejected: a group matching `pnpm-workspace.yaml` and
    `packages/*/package.json` by file name**, as [#153] first had it: the root's
    updates would stay in the runner's root group, so it makes two npm PRs a
    week, and it's a second file list to keep.
  - **Rejected: no group of jj-kit's own**, which leaves one rule less to keep
    and lets a failing update block only its own PR, but turned the dry run's
    one PR into 12.
  - **Rejected: widening the runner's root group to every npm update**, which
    changes every repo the runner covers.
  - **Rejected: one group for updates that ship and one for those that don't**:
    catalog entries have the depType
    `pnpm.catalog.default`[^renovate-npm-dep-types], so the first group needs a
    hand-kept list of the catalog names `jj-kit-eslint-config` ships, which
    drifts, and it saves no work, since that PR still needs a changeset most
    weeks.
- **okf-tools gets a PR of its own, and Renovate's managers leave its workflow
  pins alone** ([#112]): its bump fails `pnpm okf:callers` unless `okf init`
  moves the OKF callers with it, so a failure there, or a record a new rule
  fails, would hold up every other npm update in the weekly group.
  - `groupName: null`, in a rule after the group's own, since a later rule wins;
    a rule with `enabled: false` covers `jjloneman/okf-tools` for the
    `github-actions` manager, since a pin moved alone fails the same check.
  - Run on 2026-12-16 with Renovate 44.251.0: in a lookup dry run with no GitHub
    token, okf-tools moved from the group's branch to
    `renovate/jjloneman-okf-tools-0.x`, and its three workflow pins were read
    but not looked up; its own `applyPackageRules`, run over `renovate.json5`,
    marked those pins `enabled: false` and left `actions/checkout`'s alone.
- **Renovate runs `okf init` on that PR itself**, the owner's pick of 2026-12-24
  ([#252]), so it arrives with its three callers moved and needs no commit of
  the owner's, which would stop Renovate updating the branch.
  - The rule's own `postUpgradeTasks` runs three commands: the changeset
    writer's, repeated since a rule's task replaces the root's;
    `pnpm install --frozen-lockfile --ignore-scripts`; and
    `node_modules/.bin/okf init --no-git-config`.
  - `renovate-tasks.test.ts`, in `actions/require-changeset/src/`, pins both
    tasks whole, so an edit to one fails until the test says the same.
  - Its `fileFilters` commit the changeset, the callers and `okf.config.json`,
    the files okf-tools 0.9.0's `okf init` can write in jj-kit as of 2026-12-24;
    another file a later version writes stays out of the commit.
  - **The runner's `allowedCommands` must allow the last two**, each as its
    exact text between `^` and `$`, since neither has a template; that fixes the
    command, not what the installed okf-tools does.
  - **It runs an okf-tools release before anyone reviews it**, with the access
    the changeset writer has, Renovate's write access to jj-kit included, and
    okf-tools skips the 7-day wait.
    - The owner accepts that for their own package; run by hand, the same
      release ran on the owner's machine.
    - Its dependencies keep the wait, through pnpm's own floor, and
      `--ignore-scripts` keeps every package's install scripts from running.
  - Run on 2026-12-24 with Renovate 45.38.0's own `applyPackageRules` and
    post-upgrade executor, over a scratch clone rolled back to okf-tools 0.8.0:
    the bump to 0.9.0 came out with the callers `main` has and no error, and
    another package's update ran the changeset writer alone.
    - With a command refused or the install failing, each command that didn't
      run became an artifact error, and the callers didn't move.
    - A whole run on the runner is unchecked until the first okf-tools PR.
  - **`gh actions-lock` needn't run with it**: the lockfile holds an empty entry
    for each caller, and on 2026-12-24 its v0.5.1 left `actions.lock` unchanged
    after the callers moved.
  - **Rejected: Renovate moving the pins itself**, through its `github-actions`
    manager and a custom one for the `okf-version` inputs: it runs no okf-tools
    code, and would have covered the bumps to 0.8.0 and 0.9.0, but any other
    change to a caller needs `okf init` by hand again.
    - It's the one to go back to if running okf-tools there is too much access.
  - **Rejected: leaving `okf init` to the owner**, a checkout, an install and a
    push for each release.
  - **Rejected: `pnpm exec okf init`**, with or without the install before it:
    pnpm first installs whatever is missing, with install scripts on, as run on
    2026-12-24 with pnpm 12.22.0, so a failed install would be retried that way.
  - **Rejected: `pnpm dlx`**, which resolves okf-tools' dependencies outside the
    lockfile and puts a version in the command.
  - **Rejected: a script in jj-kit that wraps the commands**, which jj-kit could
    then change with no change to what the runner allows.
  - **Rejected: the commands in the root task**, which would run okf-tools on
    every Renovate PR.
  - **Rejected: a GitHub workflow that commits the callers to the branch**,
    since Renovate stops updating a branch with a commit it didn't make.
- **`sh-syntax`, `@eslint-community/regexpp` and, as of 2026-12-25, `picomatch`
  and `tinyglobby` ([#280]), as runtime dependencies, take
  `rangeStrategy: "in-range-only"`**[^renovate-range-strategy], so only the
  lockfile moves within their range.
  - Each follows another package's own range, AGENTS.md's exception to exact
    pins, so a consumer installs one copy: `sh-syntax` follows
    `prettier-plugin-sh`'s, `regexpp` follows ESLint's, and `picomatch` and
    `tinyglobby` follow Vitest's.
  - The dry run put `sh-syntax` `^0.7.0` to `^0.8.0` in the group while
    `prettier-plugin-sh@0.20.2`, still `latest`, requires `^0.7.0`; with the
    rule, that bump is gone and `regexpp`'s in-range lockfile update stays.
  - Renovate never moves these ranges, so when it bumps the package one follows,
    the owner raises the follower's range by hand in that PR if the package's
    own moved.
  - **Rejected: `enabled: false`**, which also stops their in-range updates,
    security fixes included.
- **`typescript` is held under 6.1 with `allowedVersions: "<6.1.0"`**, matching
  the catalog's comment that typescript-eslint peers on `typescript <6.1.0`.
  - It sits in a rule of its own, since `allowedVersions` and `matchUpdateTypes`
    can't share one[^renovate-allowed-versions].
  - Without it, the dry run opened a branch bumping the catalog to 7.0.2 and
    widening `jj-kit-eslint-config`'s and `jj-kit-tsconfig`'s peer ranges.
  - **Rejected: disabling `typescript` majors**, which lets a 6.1 minor through,
    which typescript-eslint's peer range rejects.
  - **Rejected: a `<27` cap on `@types/node`** for the Node 26 only decision: a
    major already gets a PR of its own, which the owner closes.

## Why

- A config holding only the differences keeps jj-kit in step with the runner's
  defaults as they change.
- One weekly npm PR costs one CI run and no hand-written changeset.

## Consequences

- **The weekly npm group usually ships something**, since
  `jj-kit-eslint-config`'s runtime dependencies come from the catalog, so a
  post-upgrade task in `renovate.json5` writes its changeset into Renovate's own
  commit (see
  [How a shipping Renovate PR gets its changeset](renovate-changeset.md)).
- **A regex custom manager in `renovate.json5` keeps the `yaml` CLI version that
  task runs current**, as no built-in manager reads it; as of 2026-12-13 no
  group matches it, so each bump is a PR of its own that releases
  `require-changeset` (see
  [How a shipping Renovate PR gets its changeset](renovate-changeset.md)).
- **Two more custom managers keep what `create-jj-kit` starts a repo on
  current**, as of 2027-01-01 ([#282]): the npm versions and the action pins in
  `packages/create/src/tool-versions.ts`.
  - The npm ones join the npm patch and minor group, since a test fails while
    they differ from jj-kit's own. A major's two updates should share one
    branch, since Renovate names it after the package and its new major by
    default; that's assumed, not checked.
  - The action pins get a PR of their own, which no test holds to jj-kit's.
- **A commit the owner adds to a Renovate branch stops Renovate updating it**
  until it merges, so an edit to that changeset, such as a major's bump, goes on
  last and the PR merges before the next run.
- **When okf-tools' task fails**, the PR opens with the bump, an "⚠️ Artifact
  update problem" comment, and callers that fail `pnpm okf:callers`.
  - **With the release under two hours old and no branch yet**, Renovate 45.38.0
    opens no PR and stops jj-kit's whole run there, so the updates after it wait
    for the next run[^renovate-branch-45].
  - So the runner allows a changed command before jj-kit's config names it.
- **Lifting the `typescript` cap** means changing `renovate.json5` too, beside
  the catalog and the peer ranges.
- **A lookup dry run stops before writing a branch**, so labels and commits show
  only on a real PR.
- **The ruleset never holds a Renovate PR for an approval.** Its
  `require_extra_approval_for_unattributed_changes` covers only PRs Copilot
  opens with no person behind them, and does nothing while the ruleset requires
  zero approvals[^github-unattributed-approval], as of 2026-12-24.
  - That day GitHub reported the runner's first two PRs, [#264] and [#265],
    ready to merge with no review.
- **Scorecard's Dependency-Update-Tool check passes on the file
  alone**[^scorecard-dependency-update-tool].

## Links

- [#153], which adds the config and the login.
- [#159], which writes a shipping Renovate PR's changeset.
- [#199], which lets Renovate update the `yaml` CLI's version.
- [#112], which gives okf-tools a PR of its own.
- [#268], which corrects why the npm group exists.
- [#271], which settles whether the ruleset holds a Renovate PR.
- [#252], which has Renovate run `okf init`.
- [#280], which adds `picomatch` and `tinyglobby` to the dependencies held to a
  range.
- [#282], which adds the managers for `create-jj-kit`'s versions.

[^github-unattributed-approval]:
    The setting "has no effect if the ruleset requires zero approvals"; GitHub
    marks it a public preview, subject to change.

[^renovate-allowed-versions]:
    "`allowedVersions` and `matchUpdateTypes` cannot be used in the same package
    rule."

[^renovate-branch-45]:
    With artifact errors, a release under two hours old and no branch, it throws
    `lockfile-error` instead of raising a PR.

[^renovate-labels]:
    `labels` is non-mergeable, so the last value wins; `addLabels` is the
    mergeable one.

[^renovate-match-file-names]:
    Renovate compares `matchFileNames` with the dependency's package file and
    also its lock file, if it has one.

[^renovate-npm-dep-types]:
    Catalog dependencies get the dynamic depType `pnpm.catalog.<name>`.

[^renovate-package-rules]:
    When several rules match, later rules may override options from earlier
    ones.

[^renovate-range-strategy]:
    `in-range-only` updates the lockfile within the existing range and never
    changes the range.

[^scorecard-dependency-update-tool]:
    The check passes when it finds a Renovate config file, such as
    `renovate.json5` or `.github/renovate.json5`.

[#112]: https://github.com/jjloneman/jj-kit/issues/112
[#153]: https://github.com/jjloneman/jj-kit/issues/153
[#159]: https://github.com/jjloneman/jj-kit/issues/159
[#199]: https://github.com/jjloneman/jj-kit/issues/199
[#252]: https://github.com/jjloneman/jj-kit/issues/252
[#264]: https://github.com/jjloneman/jj-kit/pull/264
[#265]: https://github.com/jjloneman/jj-kit/pull/265
[#268]: https://github.com/jjloneman/jj-kit/issues/268
[#271]: https://github.com/jjloneman/jj-kit/issues/271
[#280]: https://github.com/jjloneman/jj-kit/issues/280
[#282]: https://github.com/jjloneman/jj-kit/issues/282
