# @jjloneman/jj-kit-doctor

## 0.3.0

### Minor Changes

- ✨ **agents-conventions:** Report `@jjloneman/jj-kit-agents-conventions`, and check that `check` runs it, as the gate `check/agents-conventions`. `--check` now fails in any repo with a `package.json` until it installs the package, or lists it in `jj-kit.skip` with a reason. (3833b7e)
- ✨ **create:** List `@jjloneman/create-jj-kit`, always as not applicable, since it only starts new repos. The library now also exports `fetchTags`, which reads the kit's releases, `IGNORE_RULES`, the default ignore rules, and `sortVersions`. (b339bf7)
- ✨ **doctor:** Check that a repo using `@jjloneman/jj-kit-git-hooks` has an executable `.githooks/pre-commit`, `.githooks/commit-msg` and, with a `typecheck` script, `.githooks/pre-push`. `--check` now fails on a missing one until the repo adds the file by the step the report prints, or lists the hook in `jj-kit.skip` with a reason, as `hooks/commit-msg`. `--json` gains `hooks`, and a hand-written `commit-msg` is now listed as a file the package may replace. (f4a6de8)

## 0.2.0

### Minor Changes

- ✨ **git-hooks:** Commit messages are checked against `<type>(<scope>): <emoji> <subject>`: the type's own emoji, a scope, a lowercase subject, and a body of `-` bullets. The new `jj-kit-commit-msg` command does it from a repo's `commit-msg` hook, and the new `pr-title` action does it for a PR's title. A repo lists its scopes, and changes the types, under `jj-kit.commits` in its `package.json`. `jj-kit-doctor` lists `pr-title` too, so `--check` fails until a repo adds it or skips it. (ff959b9)
- ✨ **doctor:** Report whether the repo's `check` script runs each kit tool the repo uses, and fail `--check` when it isn't seen to: `check/lint` (`eslint`), `check/typecheck` (`tsc`), `check/coverage` (`vitest --coverage`), `check/format` (`prettier`), `check/agents-size` and `check/badges`. It follows commands joined by `&&` and `pnpm <script>` calls, names what it can't follow, and never runs the script. A repo that runs a gate where the command can't see, such as inside a script file, lists it in `jj-kit.skip` by that name with a reason. `--json` gains `gates`. (c18fbb3)
- ✨ **doctor:** Add `--check`, which exits 1 when a piece the repo could use is missing, for a repo's own `check` script and CI. A repo lists each piece it leaves out on purpose in its root `package.json`'s `jj-kit.skip`, by the name the report prints, with a reason; a skipped piece passes and gets a fifth state, `skipped`, and a skip with no reason, or one that no longer applies, fails. The check looks up no versions, so it never fails on an outdated piece. `--json` gains `failures`, and a crash now exits 2. (e444063)
- ✨ **doctor:** The report lists the default ignore rules a repo's `.gitignore` lacks, and the files that match one and are tracked anyway, with the steps that fix each; `--check` fails on either. The rules are `.claude/settings.local.json`, `.claude/worktrees/`, `.DS_Store` and `.vscode/settings.json` in every repo, and `.eslintcache`, `*.log`, `coverage/`, `dist/` and `node_modules/` where the repo has what writes them. A repo leaves one out in the same `jj-kit.skip` list, with a reason. `--check` now needs `git`, and fails when it can't answer. `--json` gains `ignores` and `ignoresKnown`. (1fb95cc)
- ✨ **vitest-config:** Report on `@jjloneman/jj-kit-vitest-config`, which any repo with Vitest could use. `--check` fails in such a repo until it adopts the package or lists it in `jj-kit.skip` with a reason. (0e666d1)
- ✨ **zsh-lint:** Report `@jjloneman/jj-kit-zsh-lint`, for repos that hold zsh, and add a gate, `check/zsh-lint`, which fails `--check` in a repo that uses the package when its `check` script isn't seen to run `jj-kit-zsh-lint`. (ba8d877)

## 0.1.0

### Minor Changes

- ✨ **doctor:** Add the `jj-kit-doctor` command, which a repo runs on itself to list every kit package, action and reusable workflow as in use, outdated, missing or not applicable, with the next step for each and a link to its setup. It changes no file, prints JSON with `--json`, and marks the public-only pieces as not applicable with `--private`. (efc2b6e)
