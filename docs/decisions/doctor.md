---
type: Decision
title: "Why a command reports what a repo uses from the kit"
description:
  "`jj-kit-doctor` is a read-only command a repo runs on itself, which lists
  every kit piece as in use, outdated, missing, skipped or not applicable with
  its next step; it reads the latest versions from jj-kit's git tags at run
  time, asks git which default ignore rules the repo lacks and which matching
  files it tracks, reads whether the repo's `check` script runs each kit tool it
  uses and whether each of the kit's git hooks has its file, takes a `--private`
  flag, and exits 0 whatever it finds, unless `--check` is passed, which exits 1
  when a piece is missing, an ignore rule needs something, a tool isn't seen to
  run or a hook has no file, and the repo's `jj-kit.skip` list doesn't leave it
  out with a reason."
tags:
  - check-script
  - ci
  - consumers
  - drift
  - git-hooks
  - git-tags
  - gitignore
  - jj-kit-doctor
  - pinning
  - renovate
status: stable
generated: { by: "claude-code/claude-opus-5-6", at: "2027-01-01T18:28:29Z" }
verified:
  - { by: "human:jjloneman", at: "2026-12-15T20:01:01Z" }
  - { by: "human:jjloneman", at: "2026-12-25T07:14:32Z" }
  - { by: "human:jjloneman", at: "2026-12-27T08:42:04Z" }
  - { by: "human:jjloneman", at: "2026-12-27T14:23:22Z" }
  - { by: "human:jjloneman", at: "2026-12-27T16:26:39Z" }
  - { by: "human:jjloneman", at: "2026-12-28T15:00:41Z" }
  - { by: "human:jjloneman", at: "2026-12-31T13:36:10Z" }
  - { by: "human:jjloneman", at: "2027-01-02T04:01:38Z" }
---

# Why a command reports what a repo uses from the kit

- [Consuming the kit](../references/consuming.md) has every piece's setup, but
  it can't know the repo in front of the reader: what it already uses, what's
  out of date and what it could still take.
- The owner wants any agent, in any repo, to see what the kit offers and adopt
  it easily ([#233]).

## Decision

- **As of 2026-12-15,** as [#233] built it.
- **`@jjloneman/jj-kit-doctor` ships one command, `jj-kit-doctor`**, which reads
  the repo it runs in and lists each package, action and reusable workflow with
  its state, its next step and a link to its setup.
  - **Rejected: setup instructions copied into each repo's AGENTS.md,** which
    drift in every repo and use up its size budget.
    - As of 2026-12-31, the shared conventions do go into each repo's AGENTS.md
      ([#281]): every check compares them, so they can't drift, and an agent
      needs them in every task, where it needs a setup step once (see
      [Why the shared conventions ship as a package](agents-conventions.md)).
  - **Rejected: a skill or an `llms.txt` holding every piece's setup,** a second
    copy of the setup guide that can't see what the repo already has.
  - **Rejected: only a shorter setup guide,** which still can't say what's
    missing.
- **It only reports, and changes no file.**
  - **Rejected: making the changes too,** since each piece replaces hand-written
    config that differs per repo, so a wrong edit costs more than the typing it
    saves.
- **The latest versions come from jj-kit's git tags at run time**, through one
  `git ls-remote --tags`, with git's config, prompts and logins off.
  - **Rejected: a list built into each release,** which works offline, but every
    release of any piece would have to release this package too, and an
    installed copy would still show the list of the day it was installed.
  - **Rejected: npm and the GitHub API,** nine requests or more for the same
    versions, with 60 unauthenticated GitHub API calls an hour.
  - **Rejected: no versions,** since "outdated" is one of the states asked for.
- **A `--private` flag says the repo is private**, which marks the two
  public-only pieces as not applicable; without it they're marked "public repos
  only".
  - **Rejected: asking `gh`,** which needs a login and so fails in most CI.
  - **Rejected: asking GitHub with no login,** which gives the same error for a
    private repo as for one that doesn't exist.
- **Without `--check` it exits 0 whatever it finds**, and 2 only for a bad
  argument, a repo it can't report on or a crash.
  - **Rejected on 2026-12-15, then adopted on 2026-12-25: a `--check` that exits
    1,** which needed a way to record the pieces a repo leaves out on purpose; 1
    stayed free for it, and [#283] added both.
- **As of 2026-12-25, `--check` exits 1 when a piece that applies is missing**
  ([#283]), for a repo's own `check` script and CI, since a report nobody runs
  lets a repo that never took a piece, or never heard of a new one, stay green.
  - **Rejected: failing the plain command,** since
    `pnpm dlx @jjloneman/jj-kit-doctor` is how a repo first looks at the kit,
    and a first look shouldn't fail.
  - **Rejected: a second command or bin,** since the report and the check read
    the same facts.
  - **Left out at first, then settled on 2026-12-27: checking how well a piece
    is set up too,** as the bullets on the `check` script and the git hooks
    below say.
- **Only a missing piece fails, never an outdated one.**
  - **Rejected: failing on outdated,** which would fail every repo's check the
    moment any piece releases, until its bump merges, and would need the
    network; Renovate already opens the bump.
  - **Rejected: failing on outdated behind a second flag,** more to document and
    test for the same job; it can be added later as a flag of its own, though
    not as `--check=outdated`, which `parseArgs` refuses beside a bare `--check`
    (checked by a run on Node 26).
  - **Rejected: failing on a file it can't read,** since some are read only for
    the "may replace" hint and the search for `action.yml` reaches test
    fixtures; an unread file can only make a piece look missing, never present.
- **`--check` looks up no versions**, so it reads only the repo itself, through
  its files and its `git`, and the same commit always gives the same result,
  offline and in a sandbox.
  - **Rejected: looking them up without letting them change the exit code,**
    which would put the exact version and pin in a failing piece's next step,
    but adds a network call to every `pnpm check`, and up to 10 seconds when the
    network hangs.
- **A repo lists what it leaves out in its root `package.json`'s
  `jj-kit.skip`**, each piece by the name the report prints, with a reason; a
  skipped piece passes and gets a fifth state, `skipped`, in both modes.
  - **Rejected: a file of its own, such as `.jj-kit.json`,** which would also
    work in a repo with no `package.json`; the kit already keeps its per-repo
    settings under that key, and such a repo can be missing only `scorecard`,
    the four Changesets actions and the four ignore rules every repo gets.
  - **Rejected: a `--skip` flag,** which has nowhere to put the reason a
    reviewer reads.
  - **Rejected: a list with no reasons,** since the reason is what makes a skip
    a recorded choice.
  - **Rejected: short keys, such as `"tsconfig"`, or both spellings,** a second
    name for each package that appears nowhere else, and two spellings to test;
    a short key fails with a message naming the full one.
  - **Rejected: reading a workspace member's list,** since a piece is set up
    once for the repo; a member's list fails the check instead of being ignored.
- **A skip that doesn't apply fails too**: one with no reason, one of a piece
  the repo uses, one of a piece that's already not applicable, and one naming no
  piece this version knows.
  - **Rejected: allowing a skip of a piece that's already not applicable,**
    since once the repo gains what the piece needs, the old skip would keep
    hiding it with a reason that's no longer true.
  - So a private repo passes `--private` for the two public-only pieces, and
    never skips them.
- **As of 2026-12-25, it also reports the default ignore rules** ([#285]): each
  one the repo's `.gitignore` lacks, and each tracked file that matches one,
  since an ignore rule does nothing for a tracked file; `--check` fails on
  either.
  - Git reads ignore rules only from the repo's own files and the machine's
    settings, never from a package, so the kit can only check them.
  - **Rejected: a separate package and command,** one more tool for each repo to
    install, run and bump for one check.
  - **Rejected: a row for each rule among the pieces,** since a rule has no
    version, install step or setup section, so half of each row would be empty.
  - **Rejected: a lint rule on `.gitignore`,** which can't see tracked files, or
    how several `.gitignore` files combine.
- **The owner picked rules for files that belong to one machine, plus what tools
  generate**: `.claude/settings.local.json`, `.claude/worktrees/`, `.DS_Store`
  and `.vscode/settings.json` everywhere, and `.eslintcache`, `*.log`,
  `coverage/`, `dist/` and `node_modules/` where the repo has what writes them.
  - `coverage/` and `dist/` are looked for only beside a `package.json` that
    lists a tool that writes them, since a folder of that name elsewhere can
    hold tracked files on purpose; one of the owner's repos and one fork did (as
    of 2026-12-25).
    - Where the repo tracks files in such a folder, the steps add one line for
      each package, such as `/packages/a/dist/`, since a bare `dist/` would hide
      new files there. Any other repo gets the bare name.
  - **Rejected: only the files that belong to one machine,** never wrong in any
    repo, but a repo that forgot `coverage/` or `dist/` would go unnoticed.
  - **Rejected: only `.vscode/settings.json`,** the rule the issue names, which
    leaves the other personal files open to the same mistake.
  - **Rejected: all of `.vscode/`,** since some repos share `extensions.json`,
    `launch.json` or `tasks.json` on purpose.
  - **Rejected: `.env`,** since some tools read a committed `.env` of public
    defaults.
- **It asks git, through `git check-ignore` and `git ls-files`**, and counts
  only what a `.gitignore` in the repo says, never `.git/info/exclude` or the
  machine's list, which other clones don't have.
  - Git runs with `core.excludesFile` empty and `core.ignoreCase` off, over the
    machine's own config, which stays, since git trusts a folder another user
    owns only through it.
  - Git always reads the `.git/info/exclude` of the repo it's asked in, and a
    `.gitignore` a tool writes into its own folder that ignores itself. Either
    can hide the line every clone has, or stand in for a missing one.
  - So the `.gitignore` files other clones get, the root's and each nested one
    that is tracked or not ignored, are copied into an empty git repo in the
    system's temporary folder, the rules are asked about there, and it's removed
    again; the owner picked this.
    - **Rejected: calling a rule hidden that way unknown,** which would pass a
      rule that's really missing on that machine, and fail it only in CI.
    - **Rejected: a step to edit `.git/info/exclude`,** which would fail a repo
      whose `.gitignore` is right until a private file changes.
    - **Rejected: asking in the repo's own folder and dropping an answer from a
      private `.gitignore`,** which also drops the root's line behind it, so a
      correct repo failed and a wrongly tracked file passed (checked by a run).
    - **Rejected: letting a private `.gitignore` count,** which passes a missing
      rule on the one machine that has the file.
  - A folder that's a symbolic link in this checkout, such as a linked
    `node_modules`, is judged as any other, since the copy holds no links.
  - **Rejected: comparing `.gitignore`'s lines as text,** which would miss a
    wider rule such as `.vscode/`, and pass one a later line undoes.
  - **Rejected: a package that reads `.gitignore`,** which can't say what's
    tracked, and is a second reading of the rules that can differ from git's.
- **`.DS_Store` and `*.log` are asked about in every folder the repo tracks
  files in**, which the owner picked, since a `.gitignore` that ignores
  everything and lets folders back in, such as `/*` then `!/src/`, ignores a
  made-up folder but not the repo's own.
  - A folder that lets one in on purpose passes: a `!` line names the file, such
    as `!fixtures/*.log`, or the last line to ignore it there was one for that
    file, such as `*.log` before `!fixtures/**`.
  - With a line for every file in between, such as `*.log`, `*`, `!src/**`, it's
    the `*` that `!src/**` undoes, so that folder still needs the rule.
  - The report names each such folder and the line that lets it in, and gives no
    line to add, which the owner picked too, since only the repo's owner knows
    which files its own lines let in on purpose.
    - **Rejected: exact lines to add, as for the other rules,** which are quick
      to paste, but a `*.log` below one folder's line also ignored logs another
      line lets in on purpose (checked by a run).
  - A tracked file in such a folder still passes when a line that isn't for
    every file there lets it in, such as `!/src/demo.*`; one for every file has
    `*`, `**` or `*.*` as its whole last part, such as `!/src/**`, which the
    owner picked too.
    - **Rejected: telling the two apart by whether the line matches a made-up
      name,** since a narrow line can match any name, as `!/src/*-*` matched
      `jj-kit-doctor.log` (checked by a run).
  - Each folder is asked about with an everyday name, `sample.log`, and the root
    with an odd one, `%.log`, which the owner picked too.
    - **Rejected: an odd name in both,** since `![a-z]*` misses it, so a repo
      that lets in nearly every log passed (checked by a run).
    - **Rejected: an everyday name in both,** since a line for a few logs, such
      as `!*sample*` after `*.log`, made the whole rule look missing (checked by
      a run).
    - The limits left are rare: a line for some logs, such as `!/src/s*`, can
      get its folder named, logs `![a-z]*` lets in at the root alone pass, and a
      rule of `[a-z]*.log` doesn't count as `*.log`.
  - They're asked about once the rule holds at the root, since until then every
    folder lacks it.
  - **Rejected: every such folder must ignore them,** which would flag logs a
    repo lets in on purpose, and whose step would ignore them.
  - **Rejected: leaving it as a limit,** which lets `--check` pass while logs
    are committed.
- **`--check` fails when git is missing, hangs or refuses the folder**, which
  the owner picked, so a green check always means the files were looked at.
  - **Rejected: a warning and a pass,** which turns nothing red for want of git,
    but lets a job stay green for good while a personal file is committed.
  - A folder that isn't a git repo passes, since it has no rules to fail.
- **A tracked file passes when the repo keeps it on purpose**: one a later `!`
  line lets back in, a tracked `.gitignore` over such a file, whose lines may be
  what keeps it, or a submodule `.gitmodules` declares.
  - A line that lets in what the rule should ignore, such as `!dist/**`, proves
    nothing about one file, wherever it stands among the others, so tracked
    build output is still flagged.
  - A separate calculation of the kept files agreed on all 6,552 rules it
    compared, in 2,880 random repos, allowlists included (checked by a run on
    2026-12-26).
  - **Rejected: flagging a submodule at a folder such as `dist`,** which the
    skip list could leave out, but whose step would drop the submodule. A
    package inside one isn't looked at, since the submodule has its own rules.
- **While a rule is missing and such a file is there, the steps give every line
  to add**, which the owner picked, for the top of the root's `.gitignore`,
  where each line already in the file still wins.
  - A folder's rule takes `/dist/*`, then a `!` line and a `/*` line for each
    folder down to the file, since git lets nothing back in under an ignored
    folder.
  - A line to remove, such as `!dist/**`, can also be what lets in such a file's
    folder. The steps then put the exact lines in its place, which the owner
    picked too, since at the top an older `dist/*` would undo them.
    - **Rejected: a warning that names the files that line keeps,** which is
      smaller, but leaves the reader to work out the lines.
  - Taking the printed steps in 2,080 random repos lost no kept file, hid no
    other one, and left 40 of 5,818 rules for a second run, each with a tracked
    `.gitignore` that the steps untrack (checked by a run on 2026-12-26).
  - **Rejected: naming only the files to keep,** which can't be wrong, but
    leaves the reader to work out the lines.
  - **Rejected: a missing rule's own line in the middle of the file,** which a
    line removed first moves, and which still ignored a file two folders down.
- **A `!` line that undoes a rule is removed when it names only that rule's file
  or folder, and kept when it lets in more**, which the owner picked: the rule's
  own line then goes right below it, so nothing else it lets in changes.
  - `!settings.json` and `!dist/**` go; `!.vscode/*.json`, `!*` and an exact
    name that also lets in another tracked file stay.
  - A folder's line goes below the last line that lets the folder itself in,
    such as a later `!*/`, which would undo it, even when that one is in a
    package's own `.gitignore`.
  - **Rejected: removing every such line,** which made git ignore files the rule
    doesn't cover, such as a new `launch.json`, with no word of it.
  - **Rejected: removing none,** one kind of step instead of two, but a line
    such as `!settings.json` would stay behind and do nothing.
  - **Rejected: removing it with a warning,** which leaves the reader to work
    out what was lost.
- **A step gives the line to change as well as its number**, and says the number
  is today's, since another rule's steps can move it.
- **A repo leaves a rule out in the same `jj-kit.skip` list**, by the rule as
  the report prints it, for both the missing rule and the tracked file.
  - **Rejected: a list of its own,** a second one to learn, when no piece's name
    looks like a rule; a test holds that none is shared.
- **The step for a tracked settings file says to back it up first**:
  `git rm --cached` keeps the local copy, but checking out a commit that still
  tracks the file and coming back deletes it (checked by a run).
- **As of 2026-12-27, it checks whether the repo's `check` script runs each kit
  tool the repo uses** ([#296]), the first of its two kinds of setup check,
  since a repo could install the Vitest config, run plain `vitest` in `check`,
  and never fail on coverage while the report called the piece in use.
  - There are six gates, which the owner picked: `check/lint`,
    `check/typecheck`, `check/coverage`, `check/format`, `check/agents-size` and
    `check/badges`, by one rule: a repo that uses a kit tool runs it in `check`.
  - A seventh, `check/zsh-lint`, came with `jj-kit-zsh-lint` on 2026-12-27
    ([#293]), by that same rule.
    - A `check` that runs it only on macOS, behind a test of `uname`, can't be
      followed, so such a repo skips the gate.
  - An eighth, `check/agents-conventions`, came with `jj-kit-agents-conventions`
    on 2026-12-31 ([#281]), by that rule too.
  - Each belongs to a piece, and is asked for only where the repo uses that
    piece, since a piece it lacks is already missing or skipped.
  - **Rejected: only lint, typecheck and coverage,** the three the issue names,
    fewer alarms, but a forgotten size check or badge row goes unnoticed.
- **It follows a few exact shapes of script and refuses the rest**: commands
  joined by `&&`, `pnpm <script>`, `pnpm run <script>` and
  `pnpm exec <program>`. A gate counts only when a pass of `check` means it ran
  and passed, and the report names each part it couldn't follow.
  - A test runs each shape through `sh` with a gate that fails, and holds that
    the reader never counts one whose failure `sh` lets through.
  - On 2026-12-27 all nine of the owner's repos that use the kit passed every
    gate they were asked for (checked by a run).
  - **Rejected: matching the script's text,** such as "contains `lint`", which
    passes `pnpm lint || true` and misses a script with another name.
  - **Rejected: reading more of the shell,** such as `;`, `||`, brackets and
    pipes: a first version did, and counted a gate that never runs, as in
    `true || eslint .` (checked by a run). No repo of the owner's needs one.
  - **Rejected: following `pnpm -r` and `--filter` into a workspace's
    packages,** which first needs an answer to whether one package or all must
    run the gate; none of the owner's repos that use the kit is a workspace (as
    of 2026-12-27).
  - **Rejected: following `concurrently`, `npx`, `npm run`, `yarn`, `run-p`,
    Turborepo or Nx,** each with flags that change what fails; one of the
    owner's repos uses `concurrently` in `check`, and none the others (as of
    2026-12-27).
  - **Rejected: running `check` with a stand-in for each tool,** which would
    read any shape, but runs the repo's own commands, such as a build or
    `rm -f`, from a command that promises to change nothing.
  - **Rejected: a setting that maps each gate to its script,** six lines for
    each repo that restate its scripts, where a wrong one passes.
  - **Rejected: a setting for the script's name,** when `"check": "pnpm verify"`
    does the same.
  - **Rejected: reading the CI workflow's steps too,** a second reader with more
    guessing, since a repo can run its gates there through a matrix or another
    workflow.
- **A gate it can't see fails**, which the owner picked, and the repo lists it
  in the same `jj-kit.skip`, by its name, such as
  `"check/lint": "scripts/lint.zsh runs it"`.
  - **Rejected: passing it with a note,** which never gives a false alarm, but 8
    of the owner's 18 `check` scripts run a script file for something (as of
    2026-12-27), and there a gate that's really gone would pass.
  - **Rejected: looking for the tool's name inside a script file,** which saves
    the skip, but passes on a comment that mentions the tool.
  - **Rejected: a skip list of its own,** a second one to learn, when no piece's
    or rule's name opens with `check/`; a test holds that none is shared.
- **The step names the repo's own script that runs the gate with the fewest
  other commands**, or with none a command to add, so it can be pasted.
  - It never names a script that may watch, which wouldn't end: one with a
    `--watch` flag, `vitest` with no `run`, which watches in a terminal (checked
    by a run on Vitest 5.1.2), or one with a part it can't follow.
  - It says `pnpm run`, since `pnpm ci` runs pnpm's own command whatever scripts
    the repo has (run on pnpm 12.30.1, as of 2026-12-27).
  - **Rejected: always giving the gate's own command,** which never names a
    watcher, but is wrong for a repo whose script has its own options, such as
    `tsc -p app`.
- **As of 2026-12-28, it also checks that a repo using `jj-kit-git-hooks` has a
  file for each of the package's hooks** ([#311]): `.githooks/pre-commit`,
  `.githooks/commit-msg` and `.githooks/pre-push`.
  - [#279] added the `jj-kit-commit-msg` command, which checks each commit's
    message, but a repo already on the package gets nothing from it until it
    adds the file that runs it, and nothing said so. None of the owner's nine
    repos on the package had that file (checked by a run on 2026-12-28).
  - All three are covered, not only `commit-msg`, since any of them can be
    forgotten the same way.
  - `pre-push` is asked for only where the root `package.json` has a `typecheck`
    script, which is what its command runs.
- **A missing hook file fails `--check`**, which the owner picked, and a repo
  that wants none lists the hook in `jj-kit.skip`, by its name, such as
  `"hooks/pre-push": "CI typechecks each push"`.
  - **Rejected: only listing it, with the check still passing.** No repo's check
    would ever fail over a hook it doesn't want, and none would need a skip. But
    `--check` runs inside a longer `check` script, and nobody reads the report
    of a check that passes, so the gap could stay for good (assumed, not
    checked).
  - **Rejected: names that open with `check/`, as a gate's do.** One kind of
    name would be less to learn. But those say what the `check` script runs, and
    git runs a hook; a test holds that no hook shares a name with a piece, a
    rule or a gate.
- **Any executable file counts as the hook, whatever it runs**, except one that
  names a command the package is too old for, as below. One that doesn't name
  the kit's command is printed as "may replace" on the package's row.
  - **Rejected: failing on a hand-written hook.** It would catch a repo that
    keeps an old copy of its own beside the package. But a hook can run the
    kit's command through a script of the repo's own, which this command doesn't
    read, so a hook that's set up right would fail, as with a config file below.
  - A file git would skip fails as a missing one does: one that isn't
    executable, a folder, or a link that leads nowhere.
- **On a package too old for `jj-kit-commit-msg`, the hook still fails, and its
  first step is to raise the package to 0.5.0**, the first version with the
  command; with the file alone, every commit would stop on a command that isn't
  there.
  - A file that already names the command fails the same way there, executable
    or not, since it would stop every commit too.
  - The version is the root `package.json`'s, not a workspace member's, as is
    whether the pre-commit step passes `--no-eslint`: a hook runs at the root,
    where `pnpm exec` doesn't find a member's command and `jj-kit-pre-commit`
    doesn't find a member's ESLint (checked by a run on 2026-12-28).
  - With the package only in a member, the first step for a missing file is to
    add it to the root.
  - Only a version written out in full, such as `0.4.0` or `^0.4.0`, can count
    as too old; any other form, such as `latest`, `workspace:*` or `0.4.x`,
    counts as new enough.
  - **Rejected: calling the hook not applicable until the package is new
    enough.** Such a repo would pass for now. But the report only counts what
    isn't applicable and never names it, so the repo wouldn't hear of the hook,
    and would first fail on a later update of the hooks package, not of this
    one. All nine of the owner's repos on the package were below 0.5.0 (checked
    by a run on 2026-12-28).
- **Every other setup check is left out:**
  - **Rejected: a lint rule turned off with no comment,** which the owner gave
    to ESLint, as [#312]: it already reads those comments, and marks the line.
  - **Rejected: a config file that doesn't name the kit's package,** such as a
    `tsconfig.json` with no `extends`: the one repo of the owner's it matched is
    set up right, since that file only points at others that extend the kit
    (checked by a run). The report already prints such a file as "may replace".
  - **Rejected: the order in `check`,** such as the size check after the
    formatter, since a wrong order shows itself on the next run.
  - **Rejected: a `vitest` run with `--project` or a reporter flag,** which can
    leave coverage incomplete: no repo of the owner's does it (as of
    2026-12-27).
  - **Rejected: whether git is pointed at `.githooks/`,** since
    `core.hooksPath`, the git setting that does it, belongs to each clone, so
    one commit could pass on one machine and fail in CI. The hook files
    themselves are the repo's, so those are checked, as above.
  - **Rejected: whether `.changeset/config.json` names the kit's changelog
    package,** since the report already prints a changelog script of the repo's
    own as "may replace".
  - **Rejected: whether `check` runs the doctor itself,** since a doctor nobody
    runs can't say so.
- **A crash exits 2**, caught in the bin, since Node exits 1 for an uncaught
  error (checked by a run on Node 26), the code a failed check now uses.
- **One table in its source, `pieces.ts`, holds every piece**, and a test fails
  when a folder in `packages/`, `actions/` or `workflows/` has no row.
- **Workflows are read with the `yaml` package**, its one runtime dependency.
  - **Rejected: a regex over the lines,** which would count a `uses:` inside a
    comment or a `run:` script.

## Why

- A missing piece may be a choice, so the plain command informs the reader and
  never fails a build; under `--check` the choice is written down, with its
  reason, where a reviewer sees it.
- A repo runs `--check` from a pinned dev dependency, so a new piece fails only
  the Renovate PR that bumps the doctor there, never `main`; through `pnpm dlx`
  it would fail every repo the day the piece ships.
- Every package, action and workflow already gets a `<name>@<version>` tag, so
  one call covers them all, and each tag's commit gives an action's whole pin.
- The person or agent running it knows whether the repo is public.

## Consequences

- A new piece reaches the report only with a new version of this package, so the
  first line says when one is out.
- A new piece fails the check in every repo that runs it, on its doctor bump,
  until the repo sets the piece up or skips it.
- Under `--check` the report can differ from the plain one on pieces the repo
  has: with no versions, an outdated piece reads as in use, unless it's
  installed under its old name, which needs no version to tell. What fails is
  the same either way, which a test holds.
- A new default ignore rule does the same, in each repo that lacks it, and so
  does a new gate, in each repo whose `check` isn't seen to run it, and a new
  git hook, in each repo with no file for it.
- A test fails when a kit package ships a command that is neither a gate's nor
  listed with a reason, so a new tool's gate can't be forgotten, and another
  when `jj-kit-git-hooks` ships a command that isn't a hook's.
- A repo that installs `jj-kit-git-hooks` but keeps its hooks in another folder
  skips each hook, since only `.githooks/` is looked in.
- It doesn't ask whether git tracks a hook's file, so one that was never
  committed passes on the machine that has it and fails in CI.
- It counts a tool that runs but checks nothing, such as `eslint --version` or
  coverage with its thresholds lowered, and one in a script named like one of
  pnpm's own commands, such as `audit`, though `pnpm audit` runs pnpm's.
- It doesn't see a gate in a `pre` or `post` script.
- A repo with no root `package.json` has no skip list, and can't hold a dev
  dependency there, so it runs the check through `pnpm dlx` and passes once it
  uses each piece, keeps each ignore rule, runs each gate and has each hook that
  applies.
- A job that runs `--check` needs a `git` that trusts the folder.
- A build with `tsc` alone isn't asked for `dist/`, since where it writes
  depends on its config.
- `"skipped"`, `failures`, `gates`, `hooks`, `ignores` and `ignoresKnown` are
  new to a reader of `--json`.
- `create-jj-kit` ([#282]) writes the rules in `IGNORE_RULES` into a new repo,
  and reads the kit's releases through `fetchTags`, so both are exported, as of
  2027-01-01.
  - The report lists `create-jj-kit` itself as not applicable in every repo,
    since it only starts new ones (see
    [How a command starts a new repo with the whole kit](create.md)).
- It can't see the kit's Renovate presets, which may live in another repo's
  config, so a note points at their setup.
- A heading renamed in the setup guide breaks the link an older version prints,
  which still opens the page; a test holds the current links to real headings.
- **It reads a pin as the kit's Renovate preset does**, and tests hold its
  patterns equal to the preset's and its answers to `jj-kit/pinned-uses`'.
  - It and the rule differ in two places: the rule refuses words after a pin's
    version, and a prerelease, which the preset, and so this command, accepts.
- **A repo with no `package.json` is offered no package**, only the actions and
  workflows that fit it.
  - **Rejected: offering them with a note that the repo needs a `package.json`
    first,** which still nudges a repo that isn't Node into becoming one.

## Links

- [#233], which adds the command.
- [#234], the roadmap.
- [#279], which adds the `jj-kit-commit-msg` command.
- [#281], which adds the shared conventions and their gate.
- [#282], the starter command.
- [#283], which adds `--check` and the skip list.
- [#285], which adds the default ignore rules.
- [#293], which adds the zsh linter and its gate.
- [#296], which adds the gates.
- [#311], which adds the git hooks.
- [#312], the lint rule for a rule turned off with no comment.

[#233]: https://github.com/jjloneman/jj-kit/issues/233
[#234]: https://github.com/jjloneman/jj-kit/issues/234
[#279]: https://github.com/jjloneman/jj-kit/issues/279
[#281]: https://github.com/jjloneman/jj-kit/issues/281
[#282]: https://github.com/jjloneman/jj-kit/issues/282
[#283]: https://github.com/jjloneman/jj-kit/issues/283
[#285]: https://github.com/jjloneman/jj-kit/issues/285
[#293]: https://github.com/jjloneman/jj-kit/issues/293
[#296]: https://github.com/jjloneman/jj-kit/issues/296
[#311]: https://github.com/jjloneman/jj-kit/issues/311
[#312]: https://github.com/jjloneman/jj-kit/issues/312
