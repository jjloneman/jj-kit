---
type: Decision
title: Why the AGENTS.md size check ships as a package
description:
  The AGENTS.md byte-budget check ships as `jj-kit-agents-size`, a tested
  zero-dependency command each repo runs as `pnpm agents:size` in its check and
  CI, rather than a bin in `jj-kit-git-hooks`, an action, a reusable workflow or
  an ESLint rule.
tags:
  - agent-docs
  - ci
  - consumers
  - dogfooding
  - jj-kit-agents-size
  - jj-kit-git-hooks
  - packages
  - testing
  - type-stripping
status: stable
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-13T04:31:11Z }
verified: { by: human:jjloneman, at: 2026-12-13T04:47:40Z }
---

# Why the AGENTS.md size check ships as a package

- [#140] added `.github/scripts/check-agents-size.sh`, which fails jj-kit's own
  `AGENTS.md` at 24,576 bytes, since Codex silently stops reading AGENTS.md
  files at 32 KiB combined.
- The rule holds for every repo, so [#170] ships the check to every repo that
  adopts jj-kit.

## Decision

- **It ships as `@jjloneman/jj-kit-agents-size`, a package whose one command is
  `jj-kit-agents-size`.**
  - A repo installs it and adds `"agents:size": "jj-kit-agents-size"`, then runs
    that script in its combined check, after formatting, and in CI after its
    format check, so it measures the file as Prettier wraps it.
  - It takes an optional path, `AGENTS.md` in the working folder by default, and
    `--budget <bytes>`, 24,576 by default.
  - It's zero-dependency TypeScript, tested at the kit's 100% coverage gate,
    which the bash script had no home for.
  - jj-kit runs it from source, as `node packages/agents-size/src/cli.ts`, as
    its `.githooks/` run `jj-kit-git-hooks`' source, so no build is needed; the
    bash script is gone.
  - Its name follows the `agents:size` script every repo names, rather than a
    broader one for checks that don't exist yet.
  - **Rejected: a third command in `jj-kit-git-hooks`.** No new package to
    publish, and most consumers already install it, but its name, description
    and required Prettier peer are about git hooks, and a size check runs in CI,
    where no hook does.
  - **Rejected: a composite action.** CI only, so a repo's local check couldn't
    run it and a breach would show only after a push.
  - **Rejected: a step in a reusable workflow.** CI only too, and jj-kit ships
    no reusable workflow to host it.
  - **Rejected: an ESLint rule on `AGENTS.md`.** `jj-kit-eslint-config` doesn't
    lint Markdown, so it would add a Markdown plugin to every consumer, and the
    pre-commit hook lints before Prettier rewraps, so it would measure the wrong
    size.
  - **Rejected: shipping the bash script as the command.** It would keep today's
    code, but the coverage gate counts only TypeScript, and a bash command needs
    bash.
- **It checks one file, not every nested AGENTS.md's combined size.** Codex
  joins the files from the repo root down to the folder it runs in, so a
  combined check needs each folder's chain; that's left for a repo that grows
  nested files.
- **The default path is the working folder's `AGENTS.md`**, which is the repo
  root when it runs as a `package.json` script; the bash script found jj-kit's
  root from its own folder, which a published command can't do.

## Why

- A package runs the same way in a repo's local check, in CI and by hand, while
  an action or workflow covers only CI.
- A package of its own keeps each kit package about one thing; its cost is a
  first version published by hand, as every new package's is.

## Links

- [#140]
- [#170]

[#140]: https://github.com/jjloneman/jj-kit/issues/140
[#170]: https://github.com/jjloneman/jj-kit/issues/170
