---
okf_version: "0.3"
title: "Decisions"
description:
  "Why jj-kit's packages, actions, workflows and repo rules work the way they
  do, one record per decision with the options it rejected; read it before
  changing how any of them behaves."
---

# Decisions

- [How a command starts a new repo with the whole kit](create.md) -
  `pnpm create @jjloneman/jj-kit` writes a new repo with every kit piece that
  fits it, on the versions jj-kit itself runs, and with `--github` also commits
  it, pushes it and sets it up on GitHub; a run that fails is finished by
  running the same command again, since each step looks at what's really there
  first.
- [How a record's tags are laid out](tags-layout.md) - A record's `tags` are a
  YAML block list, one `- tag` per line, sorted alphabetically, naming the 5 to
  10 specific subjects that matter most, each from the bundle's tag vocabulary;
  not a one-line flow list.
- [How a shipping Renovate PR gets its changeset](renovate-changeset.md) - A
  Renovate post-upgrade task in jj-kit's `renovate.json5` runs
  `require-changeset`'s own analysis on the branch's uncommitted updates and
  writes a patch changeset for each package or action it ships, or an empty one
  when only that is needed, into Renovate's own commit, so `🦋 Changeset` passes
  with no commit from the owner.
- [How changelog lines are built](changelog-format.md) -
  `jj-kit-changesets-changelog` prefixes each changeset's line with the gitmoji
  and scope of the commit that added it, as okf-tools does, and adds one
  `Updated dependencies` line per dependency release; it reads git from the
  current directory, and jj-kit loads its source while consumers load `dist/`.
- [How commit messages are checked](commit-message-check.md) - One small checker
  holds commit messages to `<type>(<scope>): <emoji> <subject>`, with each
  type's own emojis, a required scope and a lowercase subject; the
  `jj-kit-commit-msg` hook runs it on each commit and the `pr-title` action on
  each PR's title, and a repo sets its scopes and types in `package.json`.
- [How GitHub YAML keys are ordered](github-yaml-order.md) -
  `jj-kit-eslint-config` keeps GitHub's YAML alphabetized, like every other
  file, except a few keys pinned for a stated reason: identity and the
  conditions on whether a thing runs first, and its long block last, so nothing
  hides beneath it.
- [How jj-kit scans its own security](security-scanning.md) - OpenSSF Scorecard
  runs in the kit's reusable `scorecard.yml`, which jj-kit calls from
  `scorecard-caller.yml` on pushes to `main` and weekly, as any public consumer
  calls it, publishing its score for a shields.io badge in the root README, and
  CodeQL runs through GitHub's default setup with no workflow file; neither is a
  required check, and the failing Scorecard checks a solo maintainer can't or
  needn't fix are accepted, not traded for a score; a root `SECURITY.md` sends
  reporters to GitHub's private vulnerability reporting.
- [How jj-kit's own Renovate config is shaped](renovate-config.md) - jj-kit's
  root `renovate.json5` holds only what differs from the owner's central
  Renovate runner's shared defaults, namely the `📦 dependencies` label, one
  group for every npm patch and minor update but okf-tools', in-range-only
  updates for four runtime dependencies that follow another package's range,
  okf-tools' workflow pins left to `okf init`, which Renovate runs on okf-tools'
  own PR, `typescript` held under 6.1, custom managers for the `yaml` CLI
  version the changeset writer runs and for what `create-jj-kit` starts a repo
  on, and the post-upgrade task that writes a shipping PR's changeset; `ci.yml`
  passes the runner's App login to `require-changeset`.
- [How Markdown is wrapped](markdown-wrap.md) - Prettier wraps Markdown at 80
  columns, frontmatter included, through a `proseWrap` override in
  `jj-kit-prettier-config`, for Markdown files only, that leaves changesets and
  changelogs unwrapped, so each summary stays one line.
- [How the actions are versioned](action-versions.md) - Each action is a private
  workspace package under `actions/`, which Changesets versions, changelogs and
  tags as `<name>@<version>` with nothing published; consumers pin it by SHA
  with that tag in a comment, which the kit's Renovate preset keeps up to date.
- [How the actions' own dependencies are pinned](action-pins.md) - Every
  third-party action the kit's actions use is pinned by full commit SHA with its
  exact tag in a comment, which Renovate's built-in `github-actions` manager
  reads and updates, while jj-kit's workflows name exact tags that GitHub's
  workflow lockfile pins; never by a tag alone, which the upstream can move
  under every consumer at once.
- [How the ESLint plugin is shaped](eslint-plugin.md) - `jj-kit-eslint-plugin`
  registers its rules under the `jj-kit` namespace, set as `meta.namespace` too,
  exports the plugin as its default and each rule by name, turns on in
  `recommended` only the rules whose `meta.docs.recommended` is `true`, and is
  loaded from source through its workspace `exports`; `pinned-uses`, which reads
  YAML, joined it from `eslint-rules/`, and `no-blank-line-in-import-group`
  reuses perfectionist's own `sort-imports` grouping; `lines-around-comment`
  runs stylistic's own rule, minus its report on a comment that opens a value or
  a list; `long-comment-block`, in `recommended`, reports a stacked `//` comment
  of three lines or more, fixing it into a starred block where it's safe, and a
  multi-line block that isn't starred; `header-comment-spacing`, in
  `recommended`, reports a header block comment or `//` pragma that
  `sort-imports`, `sort-exports` or `sort-modules` would move with the file's
  first statement, fixing it ahead of the sorter; the plugin's YAML rules,
  `pinned-uses`, `multi-key-item-spacing` and `emoji-job-step-names`,
  `lines-around-comment`, `no-blank-line-in-import-group`,
  `table-test-description` and `test-phase-comments` stay out of `recommended`;
  `table-test-description` reports a table test not named by its rows'
  `description`; `test-phase-comments` reports a test that marks none of its
  phases, a malformed phase and two stacked ones; each rule's docs are their own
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
  more parameters, unless something else fixes its signature.
- [How the monorepo is built](workspace-tooling.md) - A plain pnpm workspace
  with Changesets, and no monorepo framework such as Nx, Turborepo or Lerna;
  shared versions live in a pnpm catalog, packages depend on each other as
  `workspace:*`, tsdown builds them and publint plus attw check what they
  publish.
- [How the repo and its packages are named](naming.md) - The repo is `jj-kit`,
  and each package is `@jjloneman/jj-kit-<name>` under the owner's existing npm
  scope, so the packages sort together and Renovate can group them by prefix.
- [How the shared tsconfigs are split](tsconfig-split.md) - `jj-kit-tsconfig`
  ships four bases split by how code runs: `base.json` for the strict checks
  every project shares, `node.json` for code Node runs under type stripping,
  `bundler.json` for bundled code and `lib.json` for published packages,
  following the TypeScript docs' module templates.
- [How the shared Vitest config gates coverage](vitest-config.md) -
  `jj-kit-vitest-config` exports `createConfig(options)`, which gates coverage
  at 100% over globs each repo must name, takes a reason for each file left out,
  and fails when a glob matches nothing or a run measured no file, both of which
  Vitest's own threshold passes; anything else goes through Vitest's
  `mergeConfig`.
- [What the actions require of a consumer](action-requirements.md) - The kit's
  actions run on a Linux or macOS runner after the consumer's own setup step,
  with Node 26, pnpm, `@changesets/cli` 3 or later and, for a Renovate PR, pnpm
  10.26 or later and `yq` v4, except `owner-approval`, which needs only Node 26,
  and `pr-title`, which needs a checkout too; they fail clearly when Node or the
  Changesets CLI is too old or missing, rather than bringing their own.
- [What the shared ESLint config holds](eslint-config.md) -
  `jj-kit-eslint-config` exports `createConfig(options)`, the config every copy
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
  for `dist/`.
- [What the shared Prettier config holds](prettier-config.md) -
  `jj-kit-prettier-config` ships the settings every copy shared, with its
  plugins as imported modules so pnpm consumers can load them,
  `prettier-plugin-sh` kept to shell files, named `OVERRIDES` and `PLUGINS`
  exports to add to, a Markdown wrap at 80 columns that a repo can turn off, and
  a `createZshConfig` variant; it leaves `package.json` order to ESLint.
- [Which badges the READMEs show](readme-badges.md) - Each published package's
  README opens with one row of shields.io badges, sorted by label ignoring case
  and a leading emoji, nearly all read live from npm or GitHub, with Simple
  Icons logos where one exists, and absolute links so the row works on
  npmjs.com; the root README reads its pnpm and TypeScript versions live, links
  each package and action heading to its folder, and shows each package's npm
  version under its heading; `jj-kit-readme-badges` writes every row from one
  table of badge definitions and each `package.json`, and its `--check` fails CI
  when a row drifts.
- [Which token opens the version PR](version-pr-token.md) - The rolling version
  PR is opened with the workflow's own `GITHUB_TOKEN`, so its CI run needs one
  approval click per release and each repo allows GitHub Actions to create pull
  requests; a GitHub App token is a later, separate decision.
- [Why a command reports what a repo uses from the kit](doctor.md) -
  `jj-kit-doctor` is a read-only command a repo runs on itself, which lists
  every kit piece as in use, outdated, missing, skipped or not applicable with
  its next step; it reads the latest versions from jj-kit's git tags at run
  time, asks git which default ignore rules the repo lacks and which matching
  files it tracks, reads whether the repo's `check` script runs each kit tool it
  uses and whether each of the kit's git hooks has its file, takes a `--private`
  flag, and exits 0 whatever it finds, unless `--check` is passed, which exits 1
  when a piece is missing, an ignore rule needs something, a tool isn't seen to
  run or a hook has no file, and the repo's `jj-kit.skip` list doesn't leave it
  out with a reason.
- [Why a kit of packages and actions](why-a-kit.md) - Shared tooling ships as
  published `@jjloneman/jj-kit-*` npm packages plus composite GitHub Actions
  that each repo depends on and pins; not a template repo, whose copies drift,
  or a central runner, which leaves repos unable to run their own checks.
- [Why a PR can't change a published version](version-change-check.md) - A
  required `ci.yml` job, `🔖 Versions`, fails any PR but the version PR that
  changes a workspace package's version, makes a private one public, or adds one
  at a version other than `0.0.0`, comparing the PR's merge commit with the base
  tip by package name, since only the version PR may decide what publishes or
  tags on merge.
- [Why decisions and references are two OKF bundles](okf-bundles.md) - Why the
  kit works the way it does lives in `docs/decisions/` (`type: Decision`), and
  how it's built and consumed lives in `docs/references/` (`type: Reference`),
  as two Open Knowledge Format v0.3 bundles that agents draft, CI checks with
  okf-tools' `okf check --strict` and its house rules, and the owner signs off
  with okf-tools' `okf-verify` or on GitHub, through okf-tools' own reusable
  workflows.
- [Why each package is versioned on its own](independent-versions.md) - Each
  package has its own SemVer version, changelog and `<name>@<version>` tag, with
  no Changesets `fixed` or `linked` groups, so a breaking change in one package
  never forces a major release of the others.
- [Why empty changesets don't block a publish](publish-past-empty-changesets.md) -
  `pack-release` publishes whenever no releasing changeset is pending and
  `changeset publish-plan` lists a version npm or the git tags lack, empty
  changesets or not, so a release never waits on the next version PR's merge;
  `changesets/action/publish` never reads the pending changesets.
- [Why every PR adds a changeset](changeset-every-pr.md) - CI's required
  `🦋 Changeset` check fails a PR whose `changeset status --output` lists no
  changeset, since `changeset status` alone passes any PR that changes no
  package; a PR that ships nothing adds `pnpm changeset --empty`, and the check
  also fails a changeset whose summary opens with a hand-written label.
- [Why git hooks ship as a package](git-hooks-package.md) - Hook logic ships in
  `jj-kit-git-hooks` as the `jj-kit-commit-msg`, `jj-kit-pre-commit` and
  `jj-kit-pre-push` commands, written in tested TypeScript, so each repo's hook
  file is one line that runs one; a partially staged file is fixed from its
  staged copy alone, staged OKF records get `okf check --fix` in a temp copy of
  the commit's files, and jj-kit runs the commands from source.
- [Why the AGENTS.md size check ships as a package](agents-size-package.md) -
  The AGENTS.md byte-budget check ships as `jj-kit-agents-size`, a tested
  zero-dependency command each repo runs as `pnpm agents:size` in its check and
  CI, rather than a bin in `jj-kit-git-hooks`, an action, a reusable workflow or
  an ESLint rule.
- [Why the kit supports Node 26 only](node-26-only.md) - Every package that runs
  on Node declares `engines.node >=26`, and CI runs Node 26 alone with no
  version matrix; a consumer whose own published code supports older Node keeps
  that support, but runs its tooling, the kit included, on Node 26.
- [Why the release builds without write access](unprivileged-release-build.md) -
  `release.yml` builds and packs in a job with `contents: read` alone, through
  `pack-release` and `changesets/action/pack`, and only a second job, which
  installs but never builds, holds `contents: write`, `pull-requests: write` and
  `id-token: write` to open the version PR or publish the packed tarballs,
  installing only the root's `dependencies`; neither restores the pnpm store
  cache.
- [Why the shared conventions ship as a package](agents-conventions.md) - The
  conventions all the owner's repos share ship as `jj-kit-agents-conventions`, a
  command that writes about 3 KB of rules into each repo's AGENTS.md between
  marker comments and, with `--check`, fails when they're missing or out of
  date; a repo switches off a rule with a comment that gives a reason, and an
  opt-in Renovate preset rewrites the block on each version bump.
- [Why the version PR waits for the owner's approval](version-pr-owner-approval.md) -
  The version PR can't merge until the owner approves its head commit with a
  review, checked by a required job in its own workflow that reruns on each
  review, since no ruleset setting can require a review on one PR without
  blocking the owner's own; the kit's `owner-approval` action holds the check,
  so consumer repos can gate their own version PRs the same way.
- [Why the zsh linter ships as a zsh package](zsh-lint-package.md) -
  `jj-kit-zsh-lint` ships the owner's zsh linter as an npm package whose command
  is the zsh script itself, configured by a zsh file and run on macOS only,
  rather than from a repo of its own, as TypeScript, or through ShellCheck.

# About this bundle

- This directory is an
  [Open Knowledge Format v0.3](https://github.com/open-knowledge-format/open-knowledge-format/blob/527e81aff55992be21507e97004286789126f88c/SPEC.md)
  bundle of jj-kit's design decisions.
- One Markdown file per decision, listed above as
  `- [Title](file.md) - one-sentence description`, sorted by title.
- How the kit is built and consumed lives in the sibling
  [references bundle](../references/index.md).

## Frontmatter

```yaml
---
type: Decision
title: "Why each package is versioned on its own"
description: "Each package has its own SemVer version and changelog."
tags:
  - changelog
  - changesets
  - packages
  - releases
  - semver
sources:
  - id: changesets-config
    resource: https://github.com/changesets/changesets/blob/main/docs/config-file-options.md
    title: Changesets, config file options
status: stable
generated: { by: "claude-code/<model-id>", at: "2026-11-25T12:00:00Z" }
verified: { by: "human:jjloneman", at: "2026-11-25T13:00:00Z" }
---
```

- **The keys keep this order, and `title`, `description` and each `by` and `at`
  are quoted**; `pnpm exec okf check --fix`, then `pnpm format`, fixes both.
- **`type`**: always `Decision`.
- **`description`**: one sentence, the same text as the record's line above.
- **`tags`**: the 5 to 10 specific subjects that matter most in the record, from
  the vocabulary below (see [How a record's tags are laid out](tags-layout.md)).
  - A YAML block list right after `description`, one `- tag` per line.
  - Lowercase kebab-case, sorted alphabetically.
  - Add a tag to the vocabulary before a record uses it.
- **`sources`**: the external material a decision rests on, such as a tool's
  docs, when there is any.
  - Sorted by `id`.
  - The body cites each one with a footnote keyed to its `id`.
- **`status`**: the decision's lifecycle:
  - `draft`: written, not yet signed off;
  - `stable`: in force;
  - `deprecated`: superseded, kept for links and history.
- **`generated`**: who wrote the current text, and when.
  - `by` is `<producer>/<version>` for an agent, such as
    `claude-code/<model-id>`, or `human:<id>` for a person.
  - `at` is read from `date -u +%Y-%m-%dT%H:%M:%SZ` when written, never made up.
- **`verified`**: who signed the record off, and when, added only by
  `pnpm okf:verify`.
  - Absent means unreviewed.
  - A sign-off after a change adds an entry, and the older ones stay as history.
  - `human:jjloneman` means the owner signed it off: change the behavior it
    describes only with their agreement.

## Body

- `# Title`, then bullets on the problem the decision answers.
- `## Decision`, dated "as of" the day it was checked, with each rejected option
  as a `**Rejected:**` bullet under the choice it lost to.
- `## Why`, `## Consequences`, and `## Links` to the issues and PRs.
- Every issue or PR number in the body is a reference-style `[#N]` link, defined
  at the file's bottom, with `/pull/` for a PR.
- Footnotes keyed to `sources` ids.

## Tag vocabulary

- `actions`: The kit's composite GitHub Actions.
- `agent-docs`: `AGENTS.md` and its byte budget.
- `agents`: How coding agents draft, read and update records.
- `approvals`: Runs and PRs that wait for someone to approve them.
- `attw`: Are the Types Wrong, which checks a package's published types.
- `badges`: The shields.io badges in the root README and atop each package's
  README.
- `build`: How packages are built into `dist/`.
- `bundler`: Code a bundler builds, and the settings for it.
- `bundles`: OKF bundles and how they're laid out.
- `catalog`: pnpm's `catalog` of shared dependency versions.
- `changelog`: Each package's `CHANGELOG.md`.
- `changesets`: Changeset files, their config, and the `changeset` commands.
- `check-script`: A repo's `check` script and the gates it runs.
- `ci`: CI jobs and required checks.
- `code-scanning`: GitHub code scanning, CodeQL and the SARIF it shows in the
  Security tab.
- `comments`: Comments in source code and how they're shaped.
- `commit-msg`: The commit-msg hook.
- `commits`: Commit subjects and the conventions they follow.
- `compiler-options`: TypeScript compiler options.
- `consumers`: Repos that install the kit's packages or use its actions.
- `container-images`: `docker://` images a step names, and how they're pinned.
- `devengines`: The root's `devEngines` runtime guard.
- `dogfooding`: jj-kit using its own packages and actions.
- `drift`: Copies of shared config that diverge across repos.
- `engines`: A package's `engines` field.
- `eslint`: ESLint, its flat configs and its rules.
- `formatting`: How formatters such as Prettier treat files.
- `frontmatter`: A record's YAML frontmatter.
- `git`: How the kit runs git and reads its output.
- `git-hooks`: The `commit-msg`, `pre-commit` and `pre-push` hooks.
- `git-tags`: The git tags a release makes.
- `gitignore`: `.gitignore` files, their rules and the files they leave out.
- `github-actions`: Workflows, their tokens, and how their runs start.
- `github-app`: A GitHub App and the tokens it issues.
- `github-token`: The workflow's own `GITHUB_TOKEN`.
- `gitmoji`: The emoji after a commit subject's colon.
- `imports`: How imports are sorted, grouped and spaced.
- `javascript`: JavaScript files, such as `.mjs` scripts, and how the kit lints
  them.
- `jj-kit-agents-conventions`: The `@jjloneman/jj-kit-agents-conventions`
  package.
- `jj-kit-agents-size`: The `@jjloneman/jj-kit-agents-size` package.
- `jj-kit-changesets-changelog`: The `@jjloneman/jj-kit-changesets-changelog`
  package.
- `jj-kit-create`: The `@jjloneman/create-jj-kit` package.
- `jj-kit-doctor`: The `@jjloneman/jj-kit-doctor` package.
- `jj-kit-eslint-config`: The `@jjloneman/jj-kit-eslint-config` package.
- `jj-kit-eslint-plugin`: The `@jjloneman/jj-kit-eslint-plugin` package.
- `jj-kit-git-hooks`: The `@jjloneman/jj-kit-git-hooks` package.
- `jj-kit-prettier-config`: The `@jjloneman/jj-kit-prettier-config` package.
- `jj-kit-readme-badges`: The `@jjloneman/jj-kit-readme-badges` package.
- `jj-kit-tsconfig`: The `@jjloneman/jj-kit-tsconfig` package.
- `jj-kit-vitest-config`: The `@jjloneman/jj-kit-vitest-config` package.
- `jj-kit-zsh-lint`: The `@jjloneman/jj-kit-zsh-lint` package.
- `libraries`: Published library code and its settings.
- `markdown`: Markdown files and how they're laid out.
- `modules`: Module formats and how imports resolve.
- `monorepo`: How the repo holds several packages.
- `naming`: Names of the repo, its packages and its actions.
- `node`: Node.js versions and features the kit relies on.
- `npm`: The npm registry and package metadata.
- `npm-scope`: The `@jjloneman` npm scope.
- `okf`: The Open Knowledge Format.
- `okf-tools`: okf-tools and its `okf check` and `okf-verify` commands.
- `package-json`: A `package.json`'s fields and their order.
- `packages`: The kit's npm packages as a set.
- `peer-dependencies`: A package's `peerDependencies` and their ranges.
- `permissions`: Workflow and repo permissions.
- `pinning`: How a package or action version is pinned, by a consumer or by the
  kit itself.
- `pnpm`: pnpm and its workspace settings.
- `pre-commit`: The pre-commit hook.
- `pre-push`: The pre-push hook.
- `prettier`: Prettier and its settings.
- `publint`: publint, which checks a package's `package.json` and files.
- `pull-requests`: What every pull request must carry.
- `regex`: Regular expressions and how they're written.
- `releases`: Versioning and publishing.
- `renovate`: Renovate's dependency updates.
- `reusable-workflows`: Reusable workflows the kit offers or jj-kit calls, at
  job level.
- `rulesets`: The branch rules that protect `main`.
- `runners`: The GitHub Actions runners a job runs on.
- `scaffolding`: Starting a new repo from a command or a template.
- `scorecard`: OpenSSF Scorecard, its checks and its published score.
- `security-policy`: `SECURITY.md` and how a vulnerability is reported.
- `semver`: Semantic versioning and what counts as breaking.
- `setup-action`: The action that installs pnpm, Node and dependencies.
- `shell`: Shell scripts and running commands through a shell.
- `status`: A record's `status` lifecycle.
- `supply-chain`: What third-party code can reach, and with which credentials.
- `tags`: How a record's `tags` are written.
- `testing`: Tests and the coverage gate.
- `tsdown`: tsdown, which builds each package.
- `type-stripping`: Node running TypeScript by stripping its types.
- `typescript`: TypeScript and its versions.
- `verification`: Who signs a record off, and what that means.
- `version-pr`: The rolling `chore(release): 🚀 version packages` PR.
- `workflow-lockfile`: GitHub's workflow dependency lockfile,
  `.github/workflows/actions.lock`.
- `workspace`: The pnpm workspace and `workspace:*` dependencies.
- `worktrees`: Git worktrees and the settings each one has.
- `yaml`: YAML layout and parsing.
- `zsh`: zsh scripts and how the kit checks them.
