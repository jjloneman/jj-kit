---
type: Decision
title: "Why git hooks ship as a package"
description:
  "Hook logic ships in `jj-kit-git-hooks` as the `jj-kit-commit-msg`,
  `jj-kit-pre-commit` and `jj-kit-pre-push` commands, written in tested
  TypeScript, so each repo's hook file is one line that runs one; a partially
  staged file is fixed from its staged copy alone, staged OKF records get `okf
  check --fix` in a temp copy of the commit's files, and jj-kit runs the
  commands from source."
tags:
  - eslint
  - git-hooks
  - jj-kit-git-hooks
  - okf-tools
  - pre-commit
  - pre-push
  - prettier
  - shell
  - type-stripping
  - worktrees
status: stable
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-30T21:19:58Z" }
verified:
  - { by: "human:jjloneman", at: "2026-11-30T22:59:28Z" }
  - { by: "human:jjloneman", at: "2026-12-16T01:11:25Z" }
  - { by: "human:jjloneman", at: "2026-12-17T06:06:44Z" }
  - { by: "human:jjloneman", at: "2026-12-20T00:48:19Z" }
  - { by: "human:jjloneman", at: "2026-12-24T19:21:15Z" }
  - { by: "human:jjloneman", at: "2026-12-25T17:48:12Z" }
  - { by: "human:jjloneman", at: "2026-12-27T08:42:16Z" }
  - { by: "human:jjloneman", at: "2026-12-27T15:26:24Z" }
  - { by: "human:jjloneman", at: "2026-12-27T16:26:39Z" }
  - { by: "human:jjloneman", at: "2026-12-28T00:30:19Z" }
  - { by: "human:jjloneman", at: "2026-12-31T06:16:41Z" }
---

# Why git hooks ship as a package

- The owner's pre-commit hook was a shell script of about 90 lines, copied into
  7 repos in 2 versions ([#11]).
- jj-kit's own `.githooks/` were copies from okf-tools, with five gaps [#2]'s
  and [#3]'s reviews left for [#11]:
  - a staged file deleted from disk blocked the commit;
  - a path git C-quotes, such as one holding `"` or a tab, was never re-staged;
  - a backslash or trailing space broke the before-hash lookup, so the file was
    re-staged with its unstaged hunks;
  - a partially staged file a tool rewrote swept its unstaged hunks into the
    commit;
  - the hook linted the working tree, not the index, so a staged error that only
    an unstaged hunk fixed was committed.

## Decision

- **As of 2026-11-28,** as [#11] built it.
- **Hook logic ships as three commands** in `@jjloneman/jj-kit-git-hooks`, the
  first as of 2026-12-27 ([#279]):
  - `jj-kit-commit-msg` stops a commit whose message doesn't follow the commit
    convention (see [How commit messages are checked](commit-message-check.md));
  - `jj-kit-pre-commit` runs ESLint `--fix` and Prettier `--write` over the
    staged files, stages the fixes, and aborts the commit on an error it can't
    fix or a tool that fails to run;
  - `jj-kit-pre-push` runs `pnpm typecheck`, and `pnpm test` too with `--test`.
- **[#45] gave the package and its first two commands the `jj-kit-` prefix** on
  2026-11-28; they were planned as `kit-git-hooks`, `kit-pre-commit` and
  `kit-pre-push`.
- **Each repo's hook file is one line**, with `core.hooksPath` set by the
  `prepare` script:

  ```sh
  #!/bin/sh
  exec pnpm exec jj-kit-pre-commit
  ```

  - **Rejected: a shared shell script,** which would still be copied, and can't
    be unit-tested to the kit's coverage gate.

- **`prepare` sets `core.hooksPath` for the clone, then for the worktree it runs
  in when `extensions.worktreeConfig` is on** ([#305], the owner's pick on
  2026-12-27), so each worktree runs its own hooks.
  - The Claude desktop app writes the main checkout's `.githooks/`, as a full
    path, to the config of each worktree it makes, which overrides the clone's
    value.
  - The clone's value stays, or a clone whose first install runs in a linked
    worktree has no hooks in its other checkouts.
  - A `;`, not `&&`, follows the first command, so a locked `.git/config`, such
    as from two installs at once, doesn't skip the worktree's value.
  - jj-kit's own `prepare` is the same line, the owner's pick too, so a branch
    that edits a hook runs it on its own commits, and a hook it breaks stops
    them.
    - **Rejected: leaving jj-kit's as it was,** which keeps a branch's broken
      hook out of the app's worktrees, but leaves its hook changes unrun there.
  - **Rejected: turning `extensions.worktreeConfig` on,** as [#305] first asked:
    on git 2.98.0 and 2.54.0, a linked worktree of a bare clone then fails with
    "this operation must be run in a work tree", and a submodule's resolves to
    the wrong folder. A worktree can only override the clone's value where it's
    already on.
  - **Rejected: also having each hook file run the current worktree's copy,**
    which survives the app writing its value again, but copies shared logic back
    into every repo's hook files.

- **The logic is TypeScript**, running git and each tool through `child_process`
  with argument arrays, never a shell string.
  - Staged files come from `git diff --cached --raw -z`, which never quotes a
    path, and every git call that takes paths runs with `--literal-pathspecs`.
  - **A command reads its input from a temp file, not a pipe**, and one with no
    input gets `/dev/null` ([#325]). On 2026-12-27 a `commit-msg` hook in a test
    hung for five hours: git was waiting for the end of its input, and the hook
    still held the pipe open.
    - The cause isn't known. On 2026-12-30, over 109,000 calls of the same
      command through a pipe, in plain Node processes and in Vitest workers, on
      Node 26.15.1 at a load average of up to 140, didn't hang once. A file's
      end needs nothing closed, so that wait can't happen, whichever of Node,
      libuv or macOS was at fault.
    - The file is removed before the command starts.
    - When the temp folder can't be written, such as on a full disk, the input
      goes through a pipe as before, since the hook still has to put the index
      back then.
    - **Rejected: a time limit on each command that takes an input,** which
      would end a hang with a message. The commit would still fail, and a limit
      short enough to help could stop ESLint or Prettier while it's only slow,
      as on a busy machine.
- **ESLint's fix and Prettier run a second time, over the files ESLint linted
  and Prettier then changed** ([#300], the owner's pick on 2026-12-25), since
  ESLint pads a statement only once Prettier has wrapped it, and Prettier folds
  the doubled blank line that fix can leave.
  - Every tracked `.ts` file in jj-kit, with its lines joined and its blank
    lines stripped, went through each order on 2026-12-25, on ESLint 10.17.0 and
    Prettier 3.10.3: one round left 248 reports, and two left none.
  - A file already formatted gets one round, and a second costs another start of
    each tool.
  - An error only the second round finds, such as a regex Prettier's indent
    pushes past column 80, stops the commit.
    - It's shown without a line number, with a line saying it appears only once
      ESLint's fix and Prettier have run on the file, since the restored file
      has had neither.
  - A warning is shown once both tools pass, from the last run that linted its
    file.
  - `pnpm check` runs both rounds over the whole repo, the second through
    ESLint's cache, which the first writes afresh.
  - **Rejected: Prettier, ESLint, Prettier,** which misses a statement ESLint's
    own fix makes Prettier wrap, such as `const each = (text) => log(text)`,
    which `no-confusing-void-expression` gives braces.
  - **Rejected: Prettier, then ESLint,** which left 159 of those files for
    Prettier's check to fail on.
  - **Rejected: Prettier, ESLint, Prettier, then both again only when that last
    Prettier changed something,** which saves an ESLint start when a file only
    needs wrapping, but adds a Prettier run to every commit and a third stage.
  - **Rejected: repeating until nothing changes,** since no input was found that
    needs a third round, and two tools that disagree would never stop.
  - **Rejected: a second round on every commit,** which adds an ESLint start for
    files that are already formatted.
  - **Rejected: leaving it to CI's lint,** which costs a failed run each time.
- **A partially staged file is checked and fixed from its staged copy**, read
  from the index by SHA; the fix goes into the index alone, keeping the file's
  skip-worktree and assume-unchanged bits, and the unstaged changes stay on
  disk, unfixed.
  - These checks run before anything is fixed on disk, so a failure leaves the
    disk as it was.
  - A fully staged file is fixed on disk and re-staged, as before.
  - When a check fails, a tool crashes or a later git call fails, every fully
    staged file is put back byte for byte from a snapshot read before the run,
    so the index and disk are as the user left them, line endings included.
  - After a first round that fails, ESLint runs again without `--fix` over the
    files with errors, so its line numbers match the restored files.
  - A partially staged file's first-round errors likewise come from a run on its
    staged copy that fixes nothing.
    - When that extra run, on either kind of file, finds no error, the fixed
      text's are shown without line numbers, since an error can be on a line
      okf's fix wrote, and the commit would otherwise stop with no message; the
      owner's pick on 2026-12-15 ([#201]).
    - **Rejected: always showing the fixed text's errors,** whose line numbers
      aren't the user's.
    - **Rejected: one line saying ESLint fails after the fix,** which doesn't
      name the rule.
    - **Rejected: staging the fixes the tools could make when a check fails,**
      since `git commit -a`, `-i` and `--` roll back the hook's index changes on
      a failure, which leaves the disk fixed and the index not.
    - **Rejected: restoring from the index with `checkout-index`,** which loses
      what the clean filter normalizes, such as CRLF endings on disk.
  - **Rejected: `git stash push --keep-index` around the tools,** as lint-staged
    does: the stash stack is shared by every worktree and session in the repo,
    and a crash between stash and pop leaves the user's work in the stash.
  - **Rejected: also merging the fix into the working tree** with
    `git merge-file`, since the hook would then rewrite a file the user is
    mid-way through editing.
  - **Rejected: re-staging the whole file,** as the copied hook did, which
    sweeps the unstaged hunks into the commit.
  - A skip-worktree or assume-unchanged file always goes through the index,
    since `git add` skips it, and one whose disk copy hashes to its staged blob
    gets the fix on disk too, as under `core.ignoreStat`, which gives every
    added file the assume-unchanged bit.
- **A staged file with no regular file on disk is checked from the index by
  Prettier alone**, such as one deleted since or one outside a sparse checkout,
  since ESLint's typed lint needs the file on disk.
- **Staged OKF records get `okf check --fix` first** ([#201]), when okf-tools'
  settings, as the commit has them, name a bundle in `okf.bundles` and a
  Markdown file is staged; `--no-okf` skips it.
  - **The settings are `okf.config.json`'s when the commit has that file, else
    `package.json`'s `okf` key** ([#257]), as okf-tools reads them.
    - An `okf.config.json` that's broken or names no bundle still runs okf,
      whose own error stops the commit, since skipping the records would pass
      without a word.
    - One only marked with `git add -N` counts as absent, since the commit lacks
      it.
      - okf still reads it as an empty file in its temp copy, so the commit
        stops when `package.json` has an `okf` key too, as it does once the
        marked file is deleted from disk.
      - **Rejected: leaving such files out of the temp copy**, the owner's pick
        of 2026-12-19, since it changes how that copy is built for every commit
        with records.
    - **`jsonc-parser` parses it**, the owner's pick of 2026-12-19 and the
      package's one runtime dependency: over 25 fabricated files that day, it
      agreed with okf-tools 0.9.0 on all but a byte order mark, which the hook
      strips first.
      - **Rejected: the kit's own comment stripper**, which disagreed on 2 of
        the 25, for no dependency.
  - okf alone decides which files are records, since it reads `okf.bundles` and
    `okf.exclude` its own way, and what it fixes is what `okf.rules` turns on,
    so a repo that sets none gets no fixes.
  - **It runs before ESLint and Prettier**, not after Prettier as [#201] first
    asked: its fix writes a wrapped `description` on one line. In a run over
    jj-kit's own records under three Prettier configs on 2026-12-15, okf then
    Prettier passed both tools' checks, and Prettier then okf left up to 9 files
    Prettier would change.
  - **It runs in a temp copy of the commit's files**, checked out from a copy of
    the index, since okf-tools 0.7.0 takes no file names and reads the disk;
    only the staged files' fixes are read back, so unstaged work and other
    records are never touched.
    - It costs about 0.06 seconds for jj-kit's 343 files and 1.66 seconds for
      20,000, beside about 0.7 seconds for okf itself.
    - Two files the copy can hold get no guard, since none is needed as of
      2026-12-15, with okf-tools 0.7.0: okf left the target of a symlinked
      record, index or folder as it was, and a `git add -N` record, which the
      commit lacks, got no line in the added `index.md`.
    - **Rejected: running okf in the repo itself,** which rewrites unstaged work
      and every other record.
    - **Rejected: a temp copy of the bundles alone,** since okf checks a
      record's links to files outside them.
    - **Rejected: waiting for okf-tools to take file names,** which would be
      faster, but needs a change in another repo, and the temp copy needs none.
  - **An error from okf's spec or house rules left in a staged file stops the
    commit**, as an ESLint error does, and so does a staged file okf can't read;
    the owner's pick on 2026-12-15. Warnings are printed, and so are errors from
    the sign-off and source rules, whose codes start with `T`.
    - **Rejected: printing everything and stopping nothing,** since a commit CI
      will fail then goes through with a message that's easy to miss.
    - **Rejected: stopping on every error,** since under `okf.drafts: "block"`
      every draft is an error (`T001`), so no draft could be committed before
      its sign-off.
    - **`unsigned-not-draft` stops the commit too**, from okf-tools 0.8.0 on:
      it's a house rule (`H018`), though it's about a sign-off, and
      `okf touch --draft`, or `status: draft` by hand, clears it at once; the
      owner's pick of 2026-12-17 ([#254]).
      - **Rejected: printing it and going on,** as for the `T` codes, which
        needs a release of the package, and then CI fails the commit.
  - **An `index.md` a staged record made out of date is fixed and added to the
    commit**, with a message, even when it isn't staged; the owner's pick on
    2026-12-15, over the recommendation to leave it alone.
    - It's added only when okf changed it and a staged Markdown file sits beside
      or below it, so a commit elsewhere never picks up an old stale line.
    - It's fixed in the index alone while it, or a Markdown file beside or below
      it, has unstaged or untracked changes, since the copy on disk may already
      describe those.
    - An error okf leaves in an added index stops the commit, as one in a staged
      file does, even when it's older than the commit; the owner's pick on
      2026-12-15.
      - **Rejected: printing it and going on,** a message that's easy to miss
        before CI fails.
      - **Rejected: not adding an index that has errors,** which commits the
        stale line, so CI fails on that too.
    - **Rejected: leaving it alone and stopping the commit,** which asks for one
      more command and a `git add`.
    - **Rejected: leaving it alone and saying nothing,** which fails CI later.
  - **`--okf <file>` names the command to run in place of an installed
    okf-tools** ([#262]), for a repo that can't install it, such as okf-tools'
    own, whose hook had skipped its records without a message.
    - **It's a flag in the hook file**, as `--no-eslint` and `--no-okf` are, so
      one line shows all the hook does.
      - **Rejected: a key in `package.json`,** a second place to look, with a
        schema of its own to validate.
      - **Rejected: an environment variable,** set outside the repo, or in the
        same hook line, where a flag is clearer.
    - **Node runs the file, from a path that starts at the repo root**, so a
      `.ts` file needs neither a build nor its executable bit. A path outside
      the repo is allowed, since the repo's own hook names it on purpose.
      - **Rejected: a command on `PATH`, or one with arguments,** which needs a
        shell or word splitting, and another pnpm start per commit.
      - **Rejected: falling back to the repo's own `bin`,** since okf-tools'
        points at `dist/`, which a fresh checkout hasn't built.
      - **Rejected: okf-tools installing its own published version,** whose
        rules are the last release's, not the commit's.
    - **The copy on disk runs, not the commit's**, as ESLint's and Prettier's
      configs do, so a commit that changes the command's source and a record is
      fixed by the source on disk, unstaged changes included.
      - **Rejected: running the commit's copy in the temp copy,** which matches
        a partly staged source exactly, but needs the repo's `node_modules`
        linked in, as a run over okf-tools' source on 2026-12-24 showed, and
        can't run a built file git ignores.
    - **A path that isn't a file stops the commit, and so does a file that
      prints no report**, with its exit code and the first line it printed. The
      exit code alone stops nothing, since okf exits 1 for a finding in any
      record, staged or not, so a file that crashes after its report passes.
      - It's checked only when the step would run, so a branch without the file
        can still commit code.
  - **A repo that keeps records and has no okf stops a commit of any Markdown
    file**, naming the three ways out: install okf-tools, `--okf <file>` or
    `--no-okf`; the owner's pick on 2026-12-24 ([#262]).
    - **Rejected: printing a message and going on,** which is easy to miss, most
      of all when an agent makes the commit.
    - **Rejected: skipping the step without a message,** as before, which hid
      the gap in okf-tools' own repo.
- **ESLint and okf-tools are optional peers and Prettier a required one**, found
  in the repo's own install and run with Node, as `pnpm exec` would find them
  without another pnpm start per call; repos that don't use pnpm are out of
  scope.
  - A repo without ESLint must pass `--no-eslint`, and one that keeps records
    without okf-tools must pass `--okf <file>` or `--no-okf`.
  - **Rejected: `pnpm exec eslint` per call,** one more pnpm start each time.
- **A tool is found only at `<root>/node_modules/<name>`**, read through its
  links, so a copy in a parent folder, `NODE_PATH` or Node's global folders
  never runs in place of the "isn't installed" hint ([#51]); the file `--okf`
  names is the one exception.
  - A manifest that isn't there (`ENOENT`, `ENOTDIR`, `EISDIR` or `ELOOP`) means
    not installed; any other read error, or a manifest that isn't valid JSON, is
    thrown.
  - **Rejected: Node's resolver through `createRequire`,** which searches all of
    those too.
  - **Rejected: the resolver, accepting only a manifest under
    `<root>/node_modules`,** since it returns the real path, which pnpm's
    `enableGlobalVirtualStore` or a linked `node_modules` puts outside the repo,
    so an installed tool would read as missing (probed on 2026-11-30 with pnpm
    12.22.0).
  - **Rejected: `require.resolve` with `paths: [root]`,** which still walks up
    from `root` and always adds the global folders.
- **jj-kit's own hooks run the commands from source**, under Node's type
  stripping, found beside the hook as
  `"$(dirname "$0")/../packages/git-hooks/src/pre-commit.ts"`, or, when a copy
  or link of the hook lives elsewhere, such as in `.git/hooks/`, in the main
  checkout, then the current worktree.
  - Not from the current folder, since the Claude desktop app points each
    worktree's `core.hooksPath` at the main checkout's `.githooks/` until
    `prepare` runs there, and a worktree whose branch predates the package has
    no source of its own.
  - **Rejected: the workspace bins through `pnpm exec`,** which point at
    `dist/`, so a fresh clone's hooks would fail until `pnpm build`.
- **Pre-push checks the working tree**, and warns when tracked files have
  uncommitted changes or the push includes a commit other than HEAD.
  - Its scripts run without the variables `git rev-parse --local-env-vars`
    lists, so a test suite's git calls can't reach the repo being pushed.
  - **Rejected: typechecking a temporary worktree of each pushed ref,** which
    needs its own `pnpm install` on every push.
- **Repo-specific hooks stay local**, such as one that runs `jj-kit-zsh-lint`
  over an export of the index.

## Why

- A fix to the hooks, such as handling a path git quotes, lands once and reaches
  every repo through Renovate.
- Tested TypeScript covers each of the five gaps above, with a test per case
  against real git, ESLint and Prettier.
- Checking a partially staged file's staged copy means what's linted is what's
  committed.

## Consequences

- A consumer needs the package installed before its hooks run, which
  `pnpm install` already guarantees.
- Each partially staged file costs its own ESLint start, about a second with
  typed lint, and another when Prettier changes it.
- `git commit -- <path>` commits the fix, but leaves the real index with the
  unfixed copy, since git builds that commit from a temporary index; an
  `index.md` the hook added then shows as staged with its old text.
- A deleted record's line stays in `index.md`, unless another staged record
  makes okf rewrite that index.
- Stopping the hook with Ctrl-C while okf runs leaves the temp copy behind,
  since a signal that ends Node skips its cleanup.
- A push still passes on uncommitted fixes, with the warning, since pre-push
  checks the working tree.
- A staged file over 2 GiB stops the commit, since Prettier can't read one even
  with `--ignore-unknown`, as with the copied hook.
- A file saved while the hook runs is put back too when a check then fails,
  since the hook can't tell the user's write from a tool's.
- A file name that isn't valid UTF-8 can't be passed to git or the tools from
  Node, so on Linux such a file is skipped with a warning and committed
  unchecked.
- A fully staged file whose `.gitattributes` converts line endings on checkout,
  such as `eol=crlf`, is left rewritten on disk with Prettier's line endings,
  since git sees no change to stage, as with the copied hook.
- A worktree or submodule without its own install doesn't use the outer
  checkout's tools, so it needs its own `pnpm install` before a commit.
- A worktree the Claude desktop app reuses for a new session runs the main
  checkout's hooks again until `pnpm run prepare`, since the app writes its
  value again and a `pnpm install` with nothing to install skips `prepare` (read
  in the app's 20.3155.1 code and logs, and probed with pnpm 12.30.1, on
  2026-12-27).
- A worktree on a branch that lacks a hook file, such as one cut before the repo
  added `commit-msg`, commits without that check once `prepare` runs there,
  since git skips a missing hook.
- A tool installed only in a workspace sub-package isn't found, since pnpm
  doesn't hoist it to the root's `node_modules` by default (probed on 2026-11-30
  with pnpm 12.22.0).
- ESLint's results are read from an output file, not stdout, so a config or
  parser that prints there can't break them.

## Links

- [#11], which builds `jj-kit-git-hooks`.
- [#3], which records this decision.
- [#51], which keeps the tool lookup inside the repo.
- [#201], which adds the okf step.
- [#254], which settles what `unsigned-not-draft` does to a commit.
- [#257], which reads okf-tools' settings from `okf.config.json` too.
- [#262], which adds `--okf` and stops a commit of records with no okf.
- [#279], which adds `jj-kit-commit-msg`.
- [#300], which adds the second round.
- [#305], which has each worktree run its own hooks.
- [#325], which gives each command its input as a file.

[#2]: https://github.com/jjloneman/jj-kit/issues/2
[#3]: https://github.com/jjloneman/jj-kit/issues/3
[#11]: https://github.com/jjloneman/jj-kit/issues/11
[#45]: https://github.com/jjloneman/jj-kit/issues/45
[#51]: https://github.com/jjloneman/jj-kit/issues/51
[#201]: https://github.com/jjloneman/jj-kit/issues/201
[#254]: https://github.com/jjloneman/jj-kit/issues/254
[#257]: https://github.com/jjloneman/jj-kit/issues/257
[#262]: https://github.com/jjloneman/jj-kit/issues/262
[#279]: https://github.com/jjloneman/jj-kit/issues/279
[#300]: https://github.com/jjloneman/jj-kit/issues/300
[#305]: https://github.com/jjloneman/jj-kit/issues/305
[#325]: https://github.com/jjloneman/jj-kit/issues/325
