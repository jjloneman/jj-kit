---
"@jjloneman/jj-kit-doctor": minor
---

Report `@jjloneman/jj-kit-agents-conventions`, and check that `check` runs it, as the gate `check/agents-conventions`. `--check` now fails in any repo with a `package.json` until it installs the package, or lists it in `jj-kit.skip` with a reason.
