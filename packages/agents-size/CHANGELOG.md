# @jjloneman/jj-kit-agents-size

## 0.1.0

### Minor Changes

- ✨ **agents-size:** Add `--nested`, which also fails any chain of AGENTS.md files, from the top file down to each folder holding one, that reaches Codex's 32 KiB combined budget, or `--combined-budget <bytes>`; it lists the files with `git ls-files`, so ignored folders, nested repos and submodules are skipped. (2b38772)
- ✨ **repo:** Publish the `jj-kit-agents-size` command, which fails when `AGENTS.md` reaches its byte budget, 24,576 bytes by default, so a repo notices before Codex stops reading it; `--budget <bytes>` and a path change the budget and the file, and under GitHub Actions a failure is an error annotation. (057ae5e)
