---
"@jjloneman/jj-kit-doctor": minor
"@jjloneman/jj-kit-git-hooks": minor
"actions-lib": patch
"pr-title": minor
---

Commit messages are checked against `<type>(<scope>): <emoji> <subject>`: the type's own emoji, a scope, a lowercase subject, and a body of `-` bullets. The new `jj-kit-commit-msg` command does it from a repo's `commit-msg` hook, and the new `pr-title` action does it for a PR's title. A repo lists its scopes, and changes the types, under `jj-kit.commits` in its `package.json`. `jj-kit-doctor` lists `pr-title` too, so `--check` fails until a repo adds it or skips it.
