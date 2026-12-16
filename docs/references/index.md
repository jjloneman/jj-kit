---
okf_version: "0.3"
title: "References"
description:
  "How jj-kit is laid out, built, released and maintained, and how a repo
  installs and wires each package, action and reusable workflow; read it before
  working on the kit or adopting a piece of it."
---

# References

- [Architecture](architecture.md) - How jj-kit is laid out, which packages,
  actions and reusable workflows it ships and what each depends on, and how a
  changeset becomes an npm release and a git tag.
- [Consuming the kit](consuming.md) - How a repo installs and wires each kit
  package, action and reusable workflow, pins actions and workflows by SHA with
  a version comment that the kit's Renovate preset updates, may lock its
  workflows with GitHub's workflow lockfile, and excludes the kit from its own
  dependency moratorium.
- [Maintaining jj-kit](maintaining.md) - The procedures and details behind
  AGENTS.md's rules for working on jj-kit itself, from the layout's finer
  points, package exports, action pins, the `main` ruleset, dependencies,
  releases and the OKF records.
- [The tsconfig bases, option by option](tsconfig-options.md) - Every option
  `jj-kit-tsconfig`'s four bases set, in the order each file sets it, with why
  it's there, and what each base leaves out on purpose.

# About this bundle

- This directory is an
  [Open Knowledge Format v0.3](https://github.com/open-knowledge-format/open-knowledge-format/blob/527e81aff55992be21507e97004286789126f88c/SPEC.md)
  bundle of reference pages: how jj-kit is built and how a repo consumes it.
- Listed above as `- [Title](file.md) - one-sentence description`, sorted by
  title.
- Why the kit works the way it does is in the sibling
  [decisions bundle](../decisions/index.md), whose frontmatter rules these pages
  follow, with `type: Reference`.
- **Each package or action PR updates these pages** in the same PR as its
  change.

## Tag vocabulary

- `actions`: The kit's composite GitHub Actions.
- `agent-docs`: `AGENTS.md` and its byte budget.
- `approvals`: The owner's review the version PR waits for, and the action that
  checks it.
- `badges`: The shields.io badges in the root README and atop each package's
  README.
- `changelog`: Each package's `CHANGELOG.md`.
- `changesets`: Changeset files, their config, and the `changeset` commands.
- `ci`: CI jobs and required checks.
- `code-scanning`: GitHub code scanning, CodeQL and the SARIF it shows in the
  Security tab.
- `consumers`: Repos that install the kit's packages or use its actions.
- `dogfooding`: jj-kit using its own packages and actions.
- `git-tags`: The git tags a release makes.
- `jj-kit-agents-size`: The `@jjloneman/jj-kit-agents-size` package.
- `jj-kit-changesets-changelog`: The `@jjloneman/jj-kit-changesets-changelog`
  package.
- `jj-kit-doctor`: The `@jjloneman/jj-kit-doctor` package.
- `jj-kit-eslint-config`: The `@jjloneman/jj-kit-eslint-config` package.
- `jj-kit-eslint-plugin`: The `@jjloneman/jj-kit-eslint-plugin` package.
- `jj-kit-git-hooks`: The `@jjloneman/jj-kit-git-hooks` package.
- `jj-kit-prettier-config`: The `@jjloneman/jj-kit-prettier-config` package.
- `jj-kit-readme-badges`: The `@jjloneman/jj-kit-readme-badges` package.
- `jj-kit-tsconfig`: The `@jjloneman/jj-kit-tsconfig` package.
- `layout`: Where things live in the repo.
- `moratorium`: A repo's minimum release age for new dependency versions.
- `node`: Node.js versions and features the kit relies on.
- `npm`: The npm registry and package metadata.
- `okf-tools`: okf-tools, which checks and signs off the OKF records.
- `packages`: The kit's npm packages as a set.
- `pinning`: How a package or action version is pinned, by a consumer or by the
  kit itself.
- `pull-requests`: What every pull request must carry.
- `releases`: Versioning and publishing.
- `renovate`: Renovate's dependency updates.
- `reusable-workflows`: Reusable workflows the kit offers or jj-kit calls, at
  job level.
- `rulesets`: The ruleset that protects `main` and its required checks.
- `scorecard`: OpenSSF Scorecard, its checks and its published score.
- `setup-action`: The action that installs pnpm, Node and dependencies.
- `testing`: Tests and the coverage gate.
- `type-stripping`: Node running TypeScript by stripping its types.
- `version-pr`: The rolling `chore(release): 🚀 version packages` PR.
- `workflow-lockfile`: GitHub's workflow dependency lockfile,
  `.github/workflows/actions.lock`.
- `workspace`: The pnpm workspace and `workspace:*` dependencies.
