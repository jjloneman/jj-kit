---
"@jjloneman/jj-kit-doctor": minor
---

The report lists the default ignore rules a repo's `.gitignore` lacks, and the files that match one and are tracked anyway, with the steps that fix each; `--check` fails on either. The rules are `.claude/settings.local.json`, `.claude/worktrees/`, `.DS_Store` and `.vscode/settings.json` in every repo, and `.eslintcache`, `*.log`, `coverage/`, `dist/` and `node_modules/` where the repo has what writes them. A repo leaves one out in the same `jj-kit.skip` list, with a reason. `--check` now needs `git`, and fails when it can't answer. `--json` gains `ignores` and `ignoresKnown`.
