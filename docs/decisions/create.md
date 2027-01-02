---
type: Decision
title: "How a command starts a new repo with the whole kit"
description:
  "`pnpm create @jjloneman/jj-kit` writes a new repo with every kit piece that
  fits it, on the versions jj-kit itself runs, and with `--github` also commits
  it, pushes it and sets it up on GitHub; a run that fails is finished by
  running the same command again, since each step looks at what's really there
  first."
tags:
  - consumers
  - drift
  - jj-kit-create
  - npm
  - pinning
  - renovate
  - rulesets
  - scaffolding
  - testing
status: stable
generated: { by: "claude-code/claude-opus-5-6", at: "2027-01-01T18:54:54Z" }
verified: { by: "human:jjloneman", at: "2027-01-02T04:01:38Z" }
---

# How a command starts a new repo with the whole kit

- A new repo got the kit one piece at a time from
  [Consuming the kit](../references/consuming.md), and only when someone
  remembered.
- The owner asked for one command that leaves a repo whose `pnpm check` passes
  before its first commit, with nothing `jj-kit-doctor` calls missing ([#282]).

## Decision

- **As of 2027-01-01,** as [#282] built it.
- **`@jjloneman/create-jj-kit` starts a new repo**, run as
  `pnpm create @jjloneman/jj-kit <name>`;
  [How the repo and its packages are named](naming.md) says why its name
  differs.
- **It asks, or takes flags for, three things**: whether the repo is public,
  whether it holds code, and whether it's published to npm. With no terminal to
  ask in, a missing answer is an error, never a guess.
- **It only starts repos.** A folder that holds anything is refused, since
  adding the kit to an existing repo means replacing files someone wrote;
  `jj-kit-doctor` says what such a repo is missing.

### What keeps the written files from drifting

- **A starter's files are copies, which is what the kit exists to end**, so it
  writes as little as it can: a config that loads the kit's package, a hook
  that's one line, a workflow that calls the kit's actions (see
  [Why a kit of packages and actions](why-a-kit.md)).
- **What no later check compares with the kit**, as of 2027-01-01: the workflow
  files beyond their kit pins, the ruleset, the Changesets config and
  `pnpm-workspace.yaml`. A later change to how the kit writes one doesn't reach
  a repo already started.
  - **Rejected: shared workflows for the CI jobs first,** so that each repo's
    `ci.yml` would hold only calls to jj-kit's. A repo's own jobs, such as a
    site's build, still need a file of their own, so the copy would only get
    shorter.
- **The ignore rules come from `jj-kit-doctor`'s own list**, and the kit's
  releases from the same git tags it reads, so the two can't disagree.
- **Rejected: a GitHub template repo,** a repo GitHub copies when someone
  presses "Use this template". Its pins are as old as its last edit, and one
  template can't vary by public, code and npm.
- **Rejected: letting `jj-kit-doctor` write the files,** since the owner has it
  change no file (see
  [Why a command reports what a repo uses from the kit](doctor.md)).

### Versions

- **The kit's own pieces are the newest releases**, read from jj-kit's git tags
  when the command runs.
  - A piece with no release stops the command before it writes anything.
    **Rejected: leaving that piece out with a warning,** which would start a
    repo that fails `jj-kit-doctor --check` on its first day.
- **Everything else is at the version jj-kit itself runs**, kept in the package
  as constants, so a new repo starts on a set jj-kit's own CI has passed.
  - Renovate bumps them in the same pull request as jj-kit's own, through a
    custom manager in `renovate.json5`, and a test fails while the two differ.
    Each bump ships, so it releases this package.
  - The pins of other publishers' actions are kept the same way, but Renovate
    bumps them in a pull request of their own, so no test compares them with
    jj-kit's.
  - **Rejected: the newest version of each that's at least 7 days old,** which
    would be fresher. Nobody has tested that mix, and the kit's ESLint config
    needs TypeScript 6.0, which isn't the newest line.
  - **Rejected: reading jj-kit's list from its `main` branch at run time,**
    which would never be stale, but can be ahead of the packages that are
    released.

### GitHub, and a run that fails

- **`--github` also commits the files, makes the repo, pushes, and sets it up**:
  squash merges only, the version PR allowed, the kit's labels and, for a public
  repo, the ruleset. Without the flag nothing touches GitHub.
  - **Rejected: printing the commands to run by hand,** which needs no access to
    GitHub. The owner would rather the command ran them, handled failures and
    could pick up where it stopped.
- **Recovering is running the same command again.** The answers and the list of
  written files are saved in `.git/jj-kit-create.json`, which git never commits.
  Once every file is written, none is written again.
  - The repo's name comes from there too, so a renamed folder doesn't rename it.
  - The install and the check are skipped once the last commit holds the
    lockfile. Until it does, `--github` refuses to push, since a commit made by
    hand before the install would leave CI nothing to install from.
- **Each GitHub step looks at what's really there before it acts**, and is
  skipped when its work is done.
  - **Rejected: a saved list of finished steps,** which is simpler. A step can
    succeed on GitHub and still fail here, such as when the network drops before
    the answer comes, so the list would be wrong exactly when it's needed.
- **Nothing is undone after a failure.** **Rejected: cleaning up a half-finished
  setup,** since that means deleting a repo, which is riskier than going on.
- **It refuses rather than guess**: when `gh` is signed in as someone else, when
  a repo of that name holds other commits or has the other visibility, when
  `origin` is some other repo, and when the folder holds a file it didn't write,
  which might not be meant for others to read.
- **The ruleset goes last**, so it can't refuse the first push. Whether an
  active one would is assumed, not checked, since that takes a real repo.
- **A private repo gets no ruleset**, which GitHub doesn't offer for one on a
  free plan.

### How it's tested

- **A test makes each of the six kinds of repo in a temp folder**, runs its own
  `pnpm check`, its hooks and CI's lint job, and has the doctor report on it.
- **No test uses the network.** Each of the kit's packages is linked from its
  source, each third-party one from jj-kit's own install, and GitHub is a
  stand-in held in memory.
  - So a dependency missing from the written `package.json` is caught only for
    the kit's own peers, which a second test lists, and a real install and a
    real GitHub repo are left to the owner's first run.
- **The stand-in fails each command a run makes in turn**, once before it takes
  effect and once after, and each time a second run must end where a clean one
  does.

## Why

- The pieces are easy to take one by one and easy to forget, and a repo that
  starts without one tends to stay without it.
- Most of what the command writes is then held in place by the repo's own
  `pnpm check`, whose `kit:check` runs `jj-kit-doctor --check`.

## Consequences

- **The owner is a constant in it**: the account, the name in the license and
  the version PR's approver. It starts the owner's repos, not anyone's.
- A user whose own pnpm settings hold back new releases, with no exception for
  `@jjloneman/*`, gets an older release of this command, or an error while it
  has none old enough.
- It writes no OKF bundle and no Renovate config, which [#282] doesn't list.

## Links

- [#234], the roadmap.
- [#282], which adds the command.

[#234]: https://github.com/jjloneman/jj-kit/issues/234
[#282]: https://github.com/jjloneman/jj-kit/issues/282
