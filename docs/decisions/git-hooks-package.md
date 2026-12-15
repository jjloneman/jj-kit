---
type: Decision
title: "Why git hooks ship as a package"
description:
  "Hook logic ships in `jj-kit-git-hooks` as the `jj-kit-pre-commit` and
  `jj-kit-pre-push` commands, written in tested TypeScript, so each repo's hook
  file is one line that runs them; a partially staged file is fixed from its
  staged copy alone, and jj-kit runs the commands from source."
tags:
  - dogfooding
  - eslint
  - git
  - git-hooks
  - jj-kit-git-hooks
  - pre-commit
  - pre-push
  - prettier
  - shell
  - testing
  - type-stripping
status: stable
generated: { by: "claude-code/claude-opus-5-5", at: "2026-11-30T21:47:28Z" }
verified: { by: "human:jjloneman", at: "2026-11-30T22:59:28Z" }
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
- **Hook logic ships as two commands** in `@jjloneman/jj-kit-git-hooks`:
  - `jj-kit-pre-commit` runs ESLint `--fix` and Prettier `--write` over the
    staged files, stages the fixes, and aborts the commit on an error it can't
    fix or a tool that fails to run;
  - `jj-kit-pre-push` runs `pnpm typecheck`, and `pnpm test` too with `--test`.
- **[#45] gave the package and both commands the `jj-kit-` prefix** on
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

- **The logic is TypeScript**, running git and each tool through `child_process`
  with argument arrays, never a shell string.
  - Staged files come from `git diff --cached --raw -z`, which never quotes a
    path, and every git call that takes paths runs with `--literal-pathspecs`.
- **A partially staged file is checked and fixed from its staged copy**, read
  from the index by SHA; the fix goes into the index alone, keeping the file's
  skip-worktree and assume-unchanged bits, and the unstaged changes stay on
  disk, unfixed.
  - These checks run before anything is fixed on disk, so a failure leaves the
    disk as it was.
  - A fully staged file is fixed on disk and re-staged, as before.
  - When a check fails, a tool crashes or a later git call fails, every fully
    staged file is put back byte for byte from a snapshot read before the run,
    so the index and disk are as the user left them, line endings included, and
    ESLint then runs again without `--fix` over the files with errors, so its
    line numbers match the restored files.
  - A partially staged file's errors likewise come from a run on its staged copy
    that fixes nothing.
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
- **ESLint is an optional peer and Prettier a required one**, found in the
  repo's own install and run with Node, as `pnpm exec` would find them without
  another pnpm start per call; repos that don't use pnpm are out of scope.
  - **Rejected: `pnpm exec eslint` per call,** one more pnpm start each time.
- **A tool is found only at `<root>/node_modules/<name>`**, read through its
  links, so a copy in a parent folder, `NODE_PATH` or Node's global folders
  never runs in place of the "isn't installed" hint ([#51]).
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
    worktree's `core.hooksPath` at the main checkout's `.githooks/`, and a
    worktree whose branch predates the package has no source of its own.
  - **Rejected: the workspace bins through `pnpm exec`,** which point at
    `dist/`, so a fresh clone's hooks would fail until `pnpm build`.
- **Pre-push checks the working tree**, and warns when tracked files have
  uncommitted changes or the push includes a commit other than HEAD.
  - Its scripts run without the variables `git rev-parse --local-env-vars`
    lists, so a test suite's git calls can't reach the repo being pushed.
  - **Rejected: typechecking a temporary worktree of each pushed ref,** which
    needs its own `pnpm install` on every push.
- **Repo-specific hooks stay local**, such as a hook that lints zsh scripts.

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
  typed lint.
- `git commit -- <path>` commits the fix, but leaves the real index with the
  unfixed copy, since git builds that commit from a temporary index.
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
- A tool installed only in a workspace sub-package isn't found, since pnpm
  doesn't hoist it to the root's `node_modules` by default (probed on 2026-11-30
  with pnpm 12.22.0).
- ESLint's results are read from an output file, not stdout, so a config or
  parser that prints there can't break them.

## Links

- [#11], which builds `jj-kit-git-hooks`.
- [#3], which records this decision.
- [#51], which keeps the tool lookup inside the repo.

[#2]: https://github.com/jjloneman/jj-kit/issues/2
[#3]: https://github.com/jjloneman/jj-kit/issues/3
[#11]: https://github.com/jjloneman/jj-kit/issues/11
[#45]: https://github.com/jjloneman/jj-kit/issues/45
[#51]: https://github.com/jjloneman/jj-kit/issues/51
