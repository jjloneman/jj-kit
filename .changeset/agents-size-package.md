---
"@jjloneman/jj-kit-agents-size": minor
---

Publish the `jj-kit-agents-size` command, which fails when `AGENTS.md` reaches its byte budget, 24,576 bytes by default, so a repo notices before Codex stops reading it; `--budget <bytes>` and a path change the budget and the file, and under GitHub Actions a failure is an error annotation.
