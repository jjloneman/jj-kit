---
type: Decision
title: "Why the zsh linter ships as a zsh package"
description:
  "`jj-kit-zsh-lint` ships the owner's zsh linter as an npm package whose
  command is the zsh script itself, configured by a zsh file and run on macOS
  only, rather than from a repo of its own, as TypeScript, or through
  ShellCheck."
tags:
  - ci
  - consumers
  - drift
  - jj-kit-zsh-lint
  - packages
  - rulesets
  - runners
  - shell
  - testing
  - zsh
sources:
  - id: shellcheck-sc1071
    resource: https://github.com/koalaman/shellcheck/wiki/SC1071
    title: ShellCheck, SC1071
  - id: skipped-required
    resource: https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/collaborating-on-repositories-with-code-quality-features/troubleshooting-required-status-checks
    title: GitHub Docs, troubleshooting required status checks
status: stable
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-30T19:38:09Z" }
verified:
  - { by: "human:jjloneman", at: "2026-12-27T08:42:16Z" }
  - { by: "human:jjloneman", at: "2026-12-27T16:26:39Z" }
  - { by: "human:jjloneman", at: "2026-12-28T15:38:00Z" }
  - { by: "human:jjloneman", at: "2026-12-30T20:24:14Z" }
---

# Why the zsh linter ships as a zsh package

- [pam-duo-macos-updater](https://github.com/jjloneman/pam-duo-macos-updater)
  grew a zsh linter of its own, `scripts/lint.zsh`, since no mature one exists:
  ShellCheck refuses a zsh script[^shellcheck-sc1071].
- Other repos of the owner's hold zsh too, and each would have copied it, so
  [#293] ships it to all of them.

## Decision

- **As of 2026-12-25.** Each claim about how zsh, pnpm or git behaves was probed
  that day, on zsh 5.9 and pnpm 12.
- **It ships as `@jjloneman/jj-kit-zsh-lint`**, a package in this repo, which
  the owner picked on 2026-12-25.
  - **Rejected: a repo of its own.** A clearer name in public, but one more
    repo's rules, releases and scanning to keep up, for one package.
- **Its command is the zsh script itself**, with no build and no Node, so a git
  hook that has neither on its `PATH` can run it.
  - pnpm's shim keeps the script's `-f`, its arguments and its own path.
  - It's the kit's one package with no TypeScript, so the 100% coverage gate
    doesn't see it; a fixture for every rule, checked against the rule list,
    stands in.
  - **Rejected: rewriting it in TypeScript.** It would fit the gate, but several
    rules ask zsh itself how it splits words, which options exist and which
    parameters are special.
- **Its config is a zsh file, `zsh-lint.config.zsh`.**
  - It runs in a subshell that hands back only its settings: an `exit 0` in a
    sourced file ended the whole linter with status 0, a false pass.
  - Anything it prints, an unknown setting or a value of the wrong kind exits 2,
    since zsh carries on after a mistyped command with only a message.
  - **Rejected: JSON.** It would bring a schema and completion in editors, but
    zsh can't parse it, so every hook would need Node.
- **Each file has a class, by glob**: `entry`, `script` or `sourced`, and a zsh
  file in none is a finding, so a new script can't skip the shebang and header
  rules unnoticed.
- **Git says which files there are**, and whether the folder is in a repo at
  all, after its own variables are cleared, since a hook can inherit a `GIT_DIR`
  naming another repo.
  - Outside a repo, such as a hook's export of the index, it walks the folder
    instead; any other git failure exits 2.
- **Every rule is on unless `DISABLED_RULES` names it**, so a rule a new version
  adds applies at once.
  - **Rejected: a list of the rules to run**, where a new rule would stay off in
    every repo until someone noticed it.
- **An exemption names its file, its rules and the issue that removes it**, and
  one with a missing file, an unknown rule or no issue is a finding.
  - One whose rules no longer find anything isn't reported.
  - **Rejected: a separate list of exempt files**, as pam-duo-macos-updater had,
    which could exempt a file only from a fixed set of rules.
- **`mktemp_has_template` misses a `mktemp` run through a command such as `sudo`
  when a redirect or another command follows it**, as the linter it came from
  did. The owner accepted that on 2026-12-26.
  - **Rejected: a list of such commands and their options.** Three review rounds
    each found forms it missed or reported wrongly.
- **`unchecked_cd` misses a `cd` that opens a group, as in `(cd a; b)`, and
  `no_echo` an `echo` with no space after it, as in `echo;`**, as the linter
  they came from did. The owner accepted that on 2026-12-27.
  - **Rejected: wider patterns for both.** The one review round over them found
    checked code they reported, such as `{ cd a; } || exit 1`, and forms they
    still missed.
- **Six rules cover mistakes that code review kept finding in another zsh
  repo**, added by [#294]. Each claim here about zsh or git was probed on
  2026-12-28, on zsh 5.9.
  - **`exit_trap_covers_signals` asks for `HUP`, `INT` and `TERM` traps, not
    `QUIT`**, since zsh always ignores `QUIT`. The owner settled that on
    2026-12-25.
    - **Rejected: asking for a `QUIT` trap too.** It would clean up only after a
      subshell that sets its own trap, and cost a line in every script with
      cleanup.
  - **`no_nested_substitution` reports every `${$(cmd)}`**, though an assignment
    keeps the command's status, since an argument, a `[[ ]]` test and a `case`
    lose it.
    - It passes one with flags, as `${(f)"$(cmd)"}`, the usual way to split
      lines.
  - **`no_negated_pipeline` reports every `! a | b`**, even where any failure
    means the same thing, since a pattern can't tell a search from other work.
  - **A rule that proves too noisy is dropped and left to review, not
    weakened**, as [#294] says.
  - **Rejected: leaving all six to review**, which found these mistakes late,
    and more than once.
- **It runs on macOS only**, and exits 2 elsewhere: its rules are written for
  macOS's awk and grep, and others could give other findings.
  - **Rejected: `"os": ["darwin"]` in its `package.json`**, since a repo that
    installs it also installs in Linux CI jobs.
- **`🐚 Zsh`, a required `ci.yml` job, tests it on `macos-26`**, named rather
  than `macos-latest`, so a new image can't change a required check without a
  PR.
  - The ruleset has no bypass, so while GitHub has no macOS runner free, a PR
    that needs the job can't merge.
  - **Rejected: leaving the job out of the ruleset**, which would let a PR that
    breaks the linter merge.
- **`🐚 Zsh` asks for a macOS runner only when a change can affect it**, since
  [#331]. As of 2026-12-30, from `ci.yml` and `.github/scripts/zsh-changes.sh`.
  - From 2026-12-27 to 2026-12-28 no macOS runner was free for three pushes to
    `main` and PRs [#321], [#330] and [#333], and each time the job was
    cancelled after 15 minutes with no step run. Only one of those pushes
    changed the linter.
  - **A Linux job, `🔍 Zsh changes`, compares the changed files with the paths
    the job reads or installs from:** `packages/zsh-lint/`, `actions/setup/`,
    `ci.yml`, `actions.lock`, its own script and every file at the repo's root
    but its Markdown.
    - A doubtful path counts, so a change to the lockfile or the root
      `package.json`, as in [#321], still needs the runner. Of the 60 commits on
      `main` up to [#333], 28 would have run the job and 32 skipped it.
    - A new input outside those paths must be added to the list, or a change to
      it skips the job. A listed path that's gone, such as after a rename, fails
      `🔍 Zsh changes` instead.
    - The other packages' `package.json` files don't count, though the job's
      install reads them: the Linux jobs run the same install, and a new
      dependency changes the lockfile. An install script that failed on macOS
      alone would go unseen until the next change that counts.
  - **A skipped `🐚 Zsh` counts as passing**[^skipped-required], as
    `🦋 Changeset` and `🔖 Versions` do on the version PR.
  - **Only an answer of "not affected" skips it.** When `🔍 Zsh changes` fails,
    `🐚 Zsh` still runs, since GitHub may not block a merge on a job skipped
    because the one it needs failed[^skipped-required].
    - `🔍 Zsh changes` is a required check too, so its own failure also blocks.
  - **Pushes to `main` follow the same rule**, compared with the commit `main`
    was at before: with none of those paths changed, the job would read just
    what it read at the last commit that ran it, but for the other packages'
    `package.json` files.
    - A `macos-26` image or a Node 26 release that breaks the tests therefore
      shows up on the next change that affects the job, not on the next push.
    - A push that skips the job shows green even when the last push that needed
      it failed or got no runner, so a red `🐚 Zsh` on `main` needs a rerun or a
      fix, not a wait for the next push.
    - **Rejected: always running it on `main`.** It would catch such a break
      sooner, but leave `main` red whenever no runner is free, over changes that
      can't affect it.
  - **Rejected: leaving it as it was and rerunning by hand.** It needs no new
    job, but [#333] was cancelled five times, 15 minutes each.
  - **Rejected: a workflow of its own with a `paths` filter**, GitHub's setting
    that starts a workflow only when certain files change. It would need no
    extra job, but a required check whose workflow never starts stays pending,
    so every other PR would wait forever[^skipped-required].
  - **Rejected: checking the paths inside `🐚 Zsh`.** One job fewer, but it
    would already need the macOS runner to answer.
  - **Rejected: a step in a Linux job that already runs**, such as
    `🔒 Actions lockfile`. It would save a required check, but one red check
    would then mean two things.
  - The extra Linux job runs on every PR, a cost
    [Why every PR adds a changeset](changeset-every-pr.md) rejects for
    `🦋 Changeset`. There it would have saved only an install; here it saves a
    wait for a scarce runner, and installs nothing itself.

## Why

- A fix to a rule lands once and reaches every repo through Renovate, while
  copies drift.
- A linter's worst failure is a pass it didn't earn, so everything it can't
  check exits 2, never 0.

## Links

- [#293]
- [#294]
- [#331]

[^shellcheck-sc1071]:
    [ShellCheck, SC1071](https://github.com/koalaman/shellcheck/wiki/SC1071)

[^skipped-required]:
    GitHub Docs, troubleshooting required status checks: how a job skipped by a
    condition, one skipped after a failed `needs` job, and a workflow skipped by
    path filtering each count.

[#293]: https://github.com/jjloneman/jj-kit/issues/293
[#294]: https://github.com/jjloneman/jj-kit/issues/294
[#321]: https://github.com/jjloneman/jj-kit/pull/321
[#330]: https://github.com/jjloneman/jj-kit/pull/330
[#331]: https://github.com/jjloneman/jj-kit/issues/331
[#333]: https://github.com/jjloneman/jj-kit/pull/333
