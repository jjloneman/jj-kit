---
"@jjloneman/jj-kit-agents-size": minor
---

Add `--nested`, which also fails any chain of AGENTS.md files, from the top file down to each folder holding one, that reaches Codex's 32 KiB combined budget, or `--combined-budget <bytes>`; it lists the files with `git ls-files`, so ignored folders, nested repos and submodules are skipped.
