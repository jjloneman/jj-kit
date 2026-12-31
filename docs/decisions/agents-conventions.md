---
type: Decision
title: "Why the shared conventions ship as a package"
description:
  "The conventions all the owner's repos share ship as
  `jj-kit-agents-conventions`, a command that writes about 3 KB of rules into
  each repo's AGENTS.md between marker comments and, with `--check`, fails when
  they're missing or out of date; a repo switches off a rule with a comment that
  gives a reason, and an opt-in Renovate preset rewrites the block on each
  version bump."
tags:
  - agent-docs
  - agents
  - comments
  - consumers
  - dogfooding
  - drift
  - jj-kit-agents-conventions
  - markdown
  - packages
  - renovate
sources:
  - id: codex-agents-md
    resource: https://github.com/openai/codex/blob/52c2762786b45d64fad34cde2c0611208e4af008/codex-rs/core/src/agents_md.rs
    title: Codex, how it finds and loads AGENTS.md files
status: stable
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-31T12:28:39Z" }
verified: { by: "human:jjloneman", at: "2026-12-31T13:36:10Z" }
---

# Why the shared conventions ship as a package

- The owner's repos follow the same conventions for code, tests, commits, issues
  and PRs, and each repo's `AGENTS.md` held its own copy of them, worded its own
  way.
- Lint and the git hooks enforce part of them; the rest reach an agent only
  through what it reads ([#281]).

## Decision

- **As of 2026-12-31, they ship as `@jjloneman/jj-kit-agents-conventions`, a
  package whose one command is `jj-kit-agents-conventions`.**
  - It writes the rules into `AGENTS.md`, between
    `<!-- jj-kit-conventions:start -->` and `<!-- jj-kit-conventions:end -->`,
    and leaves every byte outside them as it was.
  - With `--check` it writes nothing, and fails when the block is missing or
    differs from the installed version's, whether someone edited it or the
    package moved on.
  - The rules' only source is the package, so a change to one reaches a repo as
    a version bump, with a changelog line.
  - jj-kit runs it from source over its own `AGENTS.md`, in `pnpm check` and in
    CI.
  - **Rejected: reading the text over the network when the command runs,** from
    a public file the owner edits. A change would reach every repo at once with
    no release, but the same commit could pass one day and fail the next, and
    the check couldn't run offline.
  - **Rejected: one package with the size check,** named `jj-kit-agents`. A repo
    would install one package instead of two, but each repo that already
    installs `jj-kit-agents-size` would have to switch to the new name.
- **The rules go in `AGENTS.md` itself, not in a file it links to.**
  - **Rejected: a linked file.** It would take almost none of the size budget,
    but an agent would read it only if it chose to open it: Codex, OpenAI's
    coding agent, joins the `AGENTS.md` files it finds and follows no import in
    them, as `agents_md.rs` shows (`openai/codex` at `52c2762`, read
    2026-12-30).
- **The block is about 3 KB, and a test caps it at 4,096 bytes,** out of the
  24,576 that `jj-kit-agents-size` allows the whole file.
  - It holds the rules a tool can't check, and those an agent needs before lint
    or a hook would tell it, such as a branch's name.
  - It names no commit types, since a repo may change its own under
    `jj-kit.commits`.
  - **Rejected: about 1 KB, only the rules no lint rule or hook checks.** It
    would leave the most room, but an agent would learn how to name a branch or
    write a commit only after getting it wrong.
  - **Rejected: about 8 KB, most of the owner's template for a new repo's
    `AGENTS.md`.** More would be said once, in one place, but it takes a third
    of the budget, and four of the nine repos checked on 2026-12-30 had less
    room than that.
- **A repo switches off a rule with a comment in its `AGENTS.md`,**
  `<!-- jj-kit-conventions:off <section>/<rule>: <reason> -->`, or
  `off <section>: <reason>` for a whole section.
  - It sits outside the block, best right above the repo's own rule, so the
    reason is where the difference is. A comment with no reason, an unknown name
    or a repeat is an error, not a rule quietly left on or off.
  - **The comment may wrap anywhere,** as the owner asked: each run of spaces
    and line breaks reads as one space, so a formatter can't change what it
    says.
  - It takes a line of its own: after other text, such as a bullet's, it's an
    error too, since it would otherwise be missed with nothing said.
  - One that fills a code span, judged by the backticks on its line alone, is
    only shown, so a doc can name one. One on a line of its own counts in a code
    fence too.
    - **Rejected: skipping code fences.** A doc could show one in a fence, but a
      fence's end depends on the lists and quotes around it. The first version
      read them itself, and in review, as of 2026-12-31, an example that showed
      a fence could hide the block's markers, so the command wrote a second
      block.
    - **Rejected: a Markdown parser package** to tell what's code. It would
      settle that, but every repo would install it for a command that has no
      dependencies otherwise.
  - **Rejected: a list in `package.json`,** under the `jj-kit` key where the
    kit's other settings are. The owner turned it down on 2026-12-31: "I don't
    like the idea of configuring the rule in package.json".
  - **Rejected: a start and an end comment around each section.** A repo would
    leave out the pairs it doesn't want, but it couldn't change a single rule,
    and the check couldn't tell a section left out on purpose from one lost by
    accident.
  - **Rejected: a config file of its own,** `agents-conventions.config.json`. It
    would keep `AGENTS.md` free of comments, but it's one more file in every
    repo, and it keeps the reason away from the rule that replaces the shared
    one.
- **Renovate rewrites the block in the PR that bumps the package,** through an
  opt-in preset, `renovate/agents-conventions.json`, since the check fails on
  that PR until the block matches.
  - It gives the package a PR of its own, installs the new version with no
    install scripts, runs the command and commits only `AGENTS.md`.
  - A repo's own rule that groups npm updates comes after the preset's and wins,
    so such a repo leaves the package out of its group.
  - It runs a new release's code on the Renovate runner before anyone reviews
    it, as jj-kit's own rule for okf-tools does (see
    [How jj-kit's own Renovate config is shaped](renovate-config.md)).
  - It's for pnpm repos on a self-hosted Renovate whose admin config allows its
    two commands.
  - **Rejected: running the command by hand on each bump's PR.** It needs
    nothing of the runner, but every change to a rule would take a checkout and
    a push in every repo.

## Why

- **It isn't the copied text that
  [Why a kit of packages and actions](why-a-kit.md) turns down.** Those copies
  drift because nothing compares them again; every check compares this block
  with the package.
- An agent needs these rules in every task, so they earn their place in the size
  budget, where a setup step it needs once doesn't.

## Consequences

- Renaming or removing a rule breaks each repo that switches it off, so it's a
  breaking release.
- A consumer's Prettier must wrap Markdown as the kit's config does, at 80
  columns, or it rewraps the block and the check fails.
- The command reads nothing of the file's Markdown but the kit's own comments
  and the link definitions at its end, so a code fence or another comment left
  open above the block isn't reported.

## Links

- [#234], the roadmap.
- [#281], which adds the package.
- [#282], the starter command, which waits for it.

[#234]: https://github.com/jjloneman/jj-kit/issues/234
[#281]: https://github.com/jjloneman/jj-kit/issues/281
[#282]: https://github.com/jjloneman/jj-kit/issues/282
