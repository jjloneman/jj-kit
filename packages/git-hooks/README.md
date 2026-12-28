# @jjloneman/jj-kit-git-hooks

<!-- jj-kit-badges:start -->

[![CI status on main](https://img.shields.io/github/actions/workflow/status/jjloneman/jj-kit/ci.yml?branch=main&label=CI&logo=githubactions&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml?query=branch%3Amain)
[![Test coverage, enforced at 100%](https://img.shields.io/badge/coverage-100%25-brightgreen?logo=vitest&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml?query=branch%3Amain)
[![npm downloads per month](https://img.shields.io/npm/dm/@jjloneman/jj-kit-git-hooks?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-git-hooks)
[![Source on GitHub](https://img.shields.io/badge/GitHub-jjloneman%2Fjj--kit-181717?logo=github&logoColor=white)](https://github.com/jjloneman/jj-kit/tree/main/packages/git-hooks)
[![Last published](https://img.shields.io/npm/last-update/@jjloneman/jj-kit-git-hooks?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-git-hooks)
[![License](https://img.shields.io/npm/l/@jjloneman/jj-kit-git-hooks?logo=opensourceinitiative&logoColor=white)](https://github.com/jjloneman/jj-kit/blob/main/LICENSE)
[![Node.js engine range](https://img.shields.io/node/v/@jjloneman/jj-kit-git-hooks?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![npm version](https://img.shields.io/npm/v/@jjloneman/jj-kit-git-hooks?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-git-hooks)
[![Design decisions in OKF](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2Fjjloneman%2Fjj-kit%2Fmain%2Fdocs%2Fdecisions%2Findex.md&search=okf_version%3A%20%22%28.%2A%29%22&replace=v%241&label=%F0%9F%93%9A%20OKF)](https://github.com/jjloneman/jj-kit/blob/main/docs/decisions/git-hooks-package.md)
[![Prettier peer range](https://img.shields.io/npm/dependency-version/@jjloneman/jj-kit-git-hooks/peer/prettier?label=peer%20Prettier&logo=prettier&logoColor=white)](https://prettier.io/)
[![pnpm version jj-kit uses](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2Fjjloneman%2Fjj-kit%2Fmain%2Fpackage.json&search=%22packageManager%22%3A%20%22pnpm%40%28%5B0-9%5D%2B%5C.%5B0-9%5D%2B%5C.%5B0-9%5D%2B%29&replace=%241&label=pnpm&color=F69220&logo=pnpm&logoColor=white)](https://pnpm.io/)
[![Provenance signed](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40jjloneman%2Fjj-kit-git-hooks%2Flatest&search=%22predicateType%22%3A%22https%3A%2F%2Fslsa%5C.dev%2Fprovenance%2Fv%5B0-9%5D%2B%22&replace=signed&label=provenance&color=brightgreen&logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-git-hooks)
[![Types bundled](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40jjloneman%2Fjj-kit-git-hooks%2Flatest&search=%22types%22%3A%22%5B%5E%22%5D%2B%5C.d%5C.%5Bcm%5D%3Fts%22&replace=bundled&label=types&logo=typescript&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-git-hooks)
[![Unpacked size](https://img.shields.io/npm/unpacked-size/@jjloneman/jj-kit-git-hooks?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-git-hooks)

<!-- jj-kit-badges:end -->

- The `jj-kit-commit-msg`, `jj-kit-pre-commit` and `jj-kit-pre-push` commands,
  so each repo's git hook is one line.
- Part of [jj-kit](https://github.com/jjloneman/jj-kit), my shared repo kit.

## 📖 Table of contents

- [📦 Install](#-install)
- [🔌 Setup](#-setup)
- [💬 jj-kit-commit-msg](#-jj-kit-commit-msg)
- [🪝 jj-kit-pre-commit](#-jj-kit-pre-commit)
- [🚀 jj-kit-pre-push](#-jj-kit-pre-push)
- [🧩 API](#-api)

## 📦 Install

- Node 26 or later and pnpm, with Prettier 3 installed in the repo root's
  `node_modules`, and ESLint 10 unless the hook passes `--no-eslint`.
- In a repo that keeps OKF records,
  [okf-tools](https://github.com/jjloneman/okf-tools) 0.7 or later there too, so
  the hook fixes them, unless the hook passes `--okf <file>` or `--no-okf`.
- `jj-kit-pre-push` runs the repo's own `typecheck` script, and its `test`
  script with `--test`, so the repo defines them.
- macOS or Linux; Windows isn't supported, since the commands start `pnpm` and
  git without a shell.

```sh
pnpm add --save-dev --save-exact @jjloneman/jj-kit-git-hooks
```

## 🔌 Setup

- **Point git at the repo's `.githooks/`** from the `prepare` script, which
  `pnpm install` runs:

  ```json
  {
    "scripts": {
      "prepare": "git config core.hooksPath .githooks; git config extensions.worktreeConfig > /dev/null && git config --worktree core.hooksPath .githooks || true"
    }
  }
  ```

  - The first command covers every checkout of the clone, each with its own
    `.githooks/`.
  - The rest is for a worktree whose own config names another folder, as the
    Claude desktop app's does: it names the main checkout's, so a branch that
    changes a hook would run the old one.
  - **Run `pnpm run prepare` once in a worktree that's already installed**,
    since a `pnpm install` with nothing to install skips it. That includes one
    the app has just reused for a new session, since it writes its value again.
  - `git config core.hooksPath` prints `.githooks` in a checkout that uses its
    own.
  - To use another folder, change it in both commands and run `pnpm run prepare`
    in each checkout, since a checkout's own value overrides the clone's.

- **`.githooks/commit-msg`**, executable:

  ```sh
  #!/bin/sh
  exec pnpm exec jj-kit-commit-msg "$@"
  ```

  - `"$@"` passes on the message file git names, which the command needs.

- **`.githooks/pre-commit`**, executable:

  ```sh
  #!/bin/sh
  exec pnpm exec jj-kit-pre-commit
  ```

- **`.githooks/pre-push`**, executable:

  ```sh
  #!/bin/sh
  exec pnpm exec jj-kit-pre-push "$@"
  ```

  - `"$@"` passes on git's `<remote> <url>`, which is how the command knows git
    ran it and reads the pushed refs.

## 💬 jj-kit-commit-msg

- **Stops a commit whose message doesn't follow
  `<type>(<scope>): <emoji> <subject>`**, such as `feat(api): ✨ add a route`,
  and prints everything to change at once:
  - the type is one of those below, with one of its own emojis;
  - the scope is there, lowercase, and one of the repo's own when it lists them;
  - the subject is fully lowercase, with no period at the end;
  - one space follows the colon and one the emoji, and a breaking change puts a
    `!` before the colon;
  - the body is `-` bullets, their other lines indented, after a blank line, and
    may end with trailers such as `Refs: #12`.

  | Type       | Emojis     |
  | ---------- | ---------- |
  | `build`    | 🛠️         |
  | `chore`    | 🔧, 🧹, ⬆️ |
  | `ci`       | ☁️         |
  | `docs`     | 📝         |
  | `feat`     | ✨         |
  | `fix`      | 🔧         |
  | `perf`     | ⚡️         |
  | `refactor` | 🏗️         |
  | `revert`   | ⏪️         |
  | `style`    | 🎨         |
  | `test`     | 🧪         |

- **A repo's own scopes and types** go in its root `package.json`:

  ```json
  {
    "jj-kit": {
      "commits": {
        "scopes": ["api", "repo"],
        "types": { "ci": ["🤖"], "config": ["🔧"], "style": [] }
      }
    }
  }
  ```

  - `scopes` lists every scope the repo takes; without it, any lowercase one
    passes.
  - `types` changes a type's emojis, adds a type or, with an empty list, drops
    one; the others keep theirs.
  - A setting of the wrong shape stops the commit and is named.

- **Some of what tools write always passes:** the scopes `actions`, `deps`,
  `deps-dev`, `okf` and `release`, 🚀 for `chore(release)`, okf-tools' sign-off
  commits, and a ` (#12)` or ` [SECURITY]` at the subject's end.
  - Renovate's ⬆️ isn't among them: a repo that sets `chore` in `types` keeps ⬆️
    in its list, or every `chore(deps): ⬆️ …` title fails.
- **An emoji must show in color.** Some, such as 🏗️ and ☁️, need an invisible
  character, U+FE0F, after them; the message says when it's missing and prints
  the emoji to copy.
- **These skip the check:**
  - `fixup!`, `squash!` and `amend!` commits, which a rebase folds away;
  - git's own `Merge …`, `Revert "…"` and `Reapply "…"` subjects;
  - a merge, a cherry-pick or a revert being finished, such as after a conflict.
- **A stopped commit's message is saved**, and the command prints how to reopen
  it.
- **Known limits:**
  - git runs no `commit-msg` hook for a plain `git revert`, `git cherry-pick` or
    `git rebase`;
  - a line starting with `#` isn't checked, since git usually drops it, though
    `git commit -m` keeps it;
  - a closing paragraph whose every line reads `Word: text`, such as `Note: …`,
    passes as trailers.
- **A squash merge's commit is made on GitHub**, where no hook runs: the
  [pr-title](https://github.com/jjloneman/jj-kit#pr-title) action checks the PR
  title it's made from, by the same rules.

## 🪝 jj-kit-pre-commit

- **Runs ESLint `--fix` and Prettier `--write` over the staged files**, each
  deciding what it owns from its own config, then stages their fixes.
  - A problem ESLint can't fix stops the commit, and so does a tool that fails
    to run.
  - `--no-eslint` runs Prettier alone, for a repo without ESLint.
- **Runs both once more over the files ESLint linted and Prettier then
  changed**, since a rule such as `@stylistic/padding-line-between-statements`
  has something to fix only once Prettier has wrapped a line.
  - It costs another start of each tool, and nothing for files that were already
    formatted.
  - An error only this second round finds, such as a comment Prettier's indent
    pushes past column 80, stops the commit; it's shown without a line number,
    with a line saying it appears only once ESLint's fix and Prettier have run
    on the file, and to run both before fixing it.
- **A fully staged file is fixed on disk and re-staged**; a file the tools left
  alone keeps whatever was staged.
  - When a check fails, a tool crashes or a later git call fails, every fully
    staged file is put back byte for byte on disk, line endings included, and as
    it was in the index.
  - After a first round that fails, ESLint runs again without `--fix` over the
    files with errors, so the errors it shows point at the lines in the restored
    files.
    - An error only the fixed text has, such as on a line okf's fix wrote, is
      shown without a line number, once the file has no error of its own.
  - A fixed file outside a sparse checkout's cone is re-staged with
    `git add --sparse`.
  - A file that vanishes during the run stays staged as it was, with a warning,
    rather than having its removal staged.
- **A partially staged file is checked from its staged copy**, so what's linted
  is what's committed.
  - So is a file with the skip-worktree or assume-unchanged bit, whose disk copy
    git doesn't compare; when that copy matches the staged one, as under
    `core.ignoreStat`, the fix goes on disk too.
  - A fix goes into the index alone, keeping the file's skip-worktree and
    assume-unchanged bits, and the unstaged changes stay on disk, unfixed; the
    command names each such file.
  - Each one costs its own ESLint start, about a second with typed lint, and
    another when Prettier changes it.
- **A staged file with no regular file on disk is checked from the index by
  Prettier alone**, such as one deleted since or one outside a sparse checkout,
  since ESLint's typed lint needs the file on disk; the command names each one.
- **Staged OKF records get `okf check --fix` first**, when the commit has an
  `okf.config.json`, or else its `package.json` names a bundle in `okf.bundles`;
  `--no-okf` skips it.
  - Without okf-tools installed, a commit of any Markdown file stops, unless the
    hook passes `--no-okf` or names okf's command itself.
  - `--okf <file>` names that command, for a repo that can't install okf-tools,
    such as okf-tools itself with `--okf src/okf-bin.ts`.
    - The path starts from the repo root, and wins over an installed okf-tools.
    - Node runs it, so it's a JavaScript or TypeScript file, with no arguments,
      and needs neither a build nor its executable bit.
    - The copy on disk runs, unstaged changes included, not the commit's.
    - A path that isn't a file stops the commit, and so does a file that prints
      no okf report.
  - It runs before ESLint and Prettier, since it writes a wrapped `description`
    on one line, which Prettier then wraps again.
  - okf reads a temp copy of the commit's files, so it never sees or changes
    unstaged work; only the staged files' fixes are brought back.
  - It fixes only what that config's `rules` turn on, such as with
    `"recommended"`, and nothing when they're unset.
  - An `okf.config.json` that's broken or names no bundle stops a commit of any
    Markdown file with okf's own error.
  - An error left in a staged file stops the commit, and so does a staged record
    okf can't read. Warnings are printed, as are errors from okf's sign-off and
    source rules, whose codes start with `T`, since a later commit settles them.
  - An `index.md` a staged record made out of date is fixed and added to the
    commit, with a message, even when it isn't staged.
    - An error left in an added index stops the commit too, even one older than
      the commit.
    - It's fixed in the index alone while it, or a Markdown file beside or below
      it, has unstaged or untracked changes.
  - It adds about a second to a commit with a staged Markdown file, more in a
    repo of many thousands of files, and nothing to any other commit.
- **Symlinks and submodules are skipped**, and left as staged.
- **Any path is safe**: spaces, non-ASCII, a leading `-`, glob characters, or a
  name such as `:0:x`.
- **Known limits:**
  - a staged file over 2 GiB stops the commit, since Prettier can't read one
    even with `--ignore-unknown`;
  - a warning's line number is from ESLint's fixed text, before the last
    Prettier run may reformat it;
  - a file you save while the hook runs is put back too, if a check then fails,
    since the hook can't tell your write from a tool's;
  - `git commit -- <path>` commits the fix, but git builds that commit from a
    temporary index, so the real index keeps the unfixed copy and shows it
    staged afterward, as it does the old text of an `index.md` the hook added;
  - a deleted record's line stays in `index.md`, unless another staged record
    makes okf rewrite that index;
  - stopping the hook with Ctrl-C while okf runs leaves its copy of the commit's
    files, a `jj-kit-tree-` folder, in the system's temp folder;
  - typed lint of a partially staged file reads its imports from the disk, not
    the index;
  - a fix that undoes every change staged since HEAD leaves nothing new to
    commit, with a warning;
  - a file name that isn't valid UTF-8 can't be passed to git or the tools from
    Node, so on Linux such a file is skipped with a warning and committed
    unchecked;
  - a fully staged file whose `.gitattributes` converts line endings on
    checkout, such as `eol=crlf`, is left rewritten on disk with Prettier's line
    endings, since git sees no change to stage.

## 🚀 jj-kit-pre-push

- **Runs `pnpm typecheck`**, and `pnpm test` after it with `--test`.
- **It checks the working tree, not the pushed commits**, so it warns when
  tracked files have uncommitted changes, and when the push includes a commit
  other than HEAD, peeling an annotated tag to its commit first.
- **A push that only deletes refs skips the checks.**
  - It reads the pushed refs only when git ran it, with `<remote> <url>`; run by
    hand, it runs the checks.
- **git's `<remote> <url>` arguments are accepted and ignored**, so the hook
  file may pass `"$@"`.
- **The scripts run without the variables `git rev-parse --local-env-vars`
  lists**, such as `GIT_DIR` and the config from `git -c`, so a test suite that
  runs git in scratch repos can't reach the repo being pushed.

## 🧩 API

- `runCommitMsg({ argv, cwd, env })`, `runPreCommit({ argv, cwd, env })` and
  `runPrePush({ argv, cwd, env, readRefs })` run the commands in-process and
  return their exit code, `runPrePush` as a promise: `0` to go ahead, `1` when a
  check failed and `2` for bad arguments.
  - `readRefs` returns the refs git wrote to stdin, and is called only when the
    arguments hold git's `<remote> <url>`.
