---
type: Decision
title: "Why the AGENTS.md size check ships as a package"
description:
  "The AGENTS.md byte-budget check ships as `jj-kit-agents-size`, a tested
  zero-dependency command each repo runs as `pnpm agents:size` in its check and
  CI, rather than a bin in `jj-kit-git-hooks`, an action, a reusable workflow or
  an ESLint rule."
tags:
  - agent-docs
  - ci
  - consumers
  - dogfooding
  - git
  - jj-kit-agents-size
  - jj-kit-git-hooks
  - packages
  - testing
  - type-stripping
sources:
  - id: codex-agents-md
    resource: https://github.com/openai/codex/blob/52c2762786b45d64fad34cde2c0611208e4af008/codex-rs/core/src/agents_md.rs
    title: Codex, how it finds and loads AGENTS.md files
  - id: codex-defaults
    resource: https://github.com/openai/codex/blob/52c2762786b45d64fad34cde2c0611208e4af008/codex-rs/config/defaults.toml
    title: Codex, default config values
status: stable
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-13T18:19:18Z" }
verified: { by: "human:jjloneman", at: "2026-12-13T19:00:06Z" }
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
- **`--nested` also checks every chain of nested AGENTS.md files**, added by
  [#195], against `--combined-budget`, 32,768 bytes by default.
  - Codex reads one file a folder, from the repo's top, the nearest folder
    holding `.git`, down to the folder it starts in, and stops at
    `project_doc_max_bytes`, 32,768 by default, counted over the chain's raw
    bytes, as `agents_md.rs` and `defaults.toml` show (`openai/codex` at
    `52c2762`, read 2026-12-13).
  - So each folder holding an `AGENTS.md` is a chain: that file and the ones in
    the folders above it. The top file alone is one too.
  - A chain fails only when the chain above it passes, so one large file is
    named once, not in every folder below it.
  - It finds the files with `git ls-files --cached --others --exclude-standard`,
    so a new file counts before its first commit, and ignored folders, nested
    repos and submodules are skipped: no one starts Codex in an ignored folder,
    and Codex gives a nested repo or submodule its own top.
  - It runs git with the command's own environment, less the variables that
    change how it reads a pathspec, and those that point it at a repo, such as a
    hook's `GIT_DIR`, unless `GIT_WORK_TREE` is set too, as for a bare repo of
    dotfiles, whose relative paths it resolves from its own working folder; it
    fails when `<file>` isn't at its repo's top, since the files above it would
    go uncounted.
  - **Rejected: on by default.** Every repo would get it with no setup, but the
    issue asked for an option, and it would fail wherever there's no `.git`,
    such as a Docker build of the repo.
  - **Rejected: a walk of the folders instead of `git ls-files`.** It needs no
    git, but it would count ignored copies, such as a worktree under
    `.claude/worktrees/`, unless it reimplemented `.gitignore`.
  - **Rejected: tracked files alone.** CI sees the same files, but a new nested
    file would pass the local check until its first commit.
  - **Rejected: counting `AGENTS.override.md` in place of a folder's
    `AGENTS.md`**, as Codex does. It's meant as a local override, so counting it
    would make the result depend on the machine; the README names the gap, as it
    does for a Codex config's fallback names.
  - **Rejected: a combined budget that cuts only past 32,768 bytes**, as Codex
    does. It would match Codex to the byte, but the top file's own check fails
    at its budget, and the two should read alike.
  - jj-kit doesn't pass `--nested` to its own check, since it has one
    `AGENTS.md`.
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
- [#195]

[#140]: https://github.com/jjloneman/jj-kit/issues/140
[#170]: https://github.com/jjloneman/jj-kit/issues/170
[#195]: https://github.com/jjloneman/jj-kit/issues/195
