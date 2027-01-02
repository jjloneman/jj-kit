# pr-title

## 0.1.1

### Patch Changes

- Updated dependencies [cd68fc7, aae76c4]
  - @jjloneman/jj-kit-git-hooks@0.5.1

## 0.1.0

### Minor Changes

- ✨ **git-hooks:** Commit messages are checked against `<type>(<scope>): <emoji> <subject>`: the type's own emoji, a scope, a lowercase subject, and a body of `-` bullets. The new `jj-kit-commit-msg` command does it from a repo's `commit-msg` hook, and the new `pr-title` action does it for a PR's title. A repo lists its scopes, and changes the types, under `jj-kit.commits` in its `package.json`. `jj-kit-doctor` lists `pr-title` too, so `--check` fails until a repo adds it or skips it. (ff959b9)

### Patch Changes

- Updated dependencies [8526c80, ff959b9, 95ea11c]
  - actions-lib@0.3.0
  - @jjloneman/jj-kit-git-hooks@0.5.0
