---
"@jjloneman/jj-kit-readme-badges": patch
---

Percent-encode the branch name in every badge URL, and let `--branch` take any name git allows, such as `release/v1#2`, except one with no letter or digit, or with `]`, `<`, `{`, a backtick or `$$`, which could break the row. `"lastCommit": true` fails the command on a branch with a `#`, which shields.io's badge refuses.
