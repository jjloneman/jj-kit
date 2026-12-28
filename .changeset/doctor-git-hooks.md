---
"@jjloneman/jj-kit-doctor": minor
---

Check that a repo using `@jjloneman/jj-kit-git-hooks` has an executable `.githooks/pre-commit`, `.githooks/commit-msg` and, with a `typecheck` script, `.githooks/pre-push`. `--check` now fails on a missing one until the repo adds the file by the step the report prints, or lists the hook in `jj-kit.skip` with a reason, as `hooks/commit-msg`. `--json` gains `hooks`, and a hand-written `commit-msg` is now listed as a file the package may replace.
