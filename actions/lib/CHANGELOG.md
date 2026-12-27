# actions-lib

## 0.3.0

### Minor Changes

- ✨ **require-changeset:** `Changeset` gains `summary`, which `parseReleasePlan` now requires of each changeset, and `readChangelogModule` reads the module a Changesets config names as its `changelog`. (8526c80)

### Patch Changes

- ✨ **git-hooks:** Commit messages are checked against `<type>(<scope>): <emoji> <subject>`: the type's own emoji, a scope, a lowercase subject, and a body of `-` bullets. The new `jj-kit-commit-msg` command does it from a repo's `commit-msg` hook, and the new `pr-title` action does it for a PR's title. A repo lists its scopes, and changes the types, under `jj-kit.commits` in its `package.json`. `jj-kit-doctor` lists `pr-title` too, so `--check` fails until a repo adds it or skips it. (ff959b9)

## 0.2.0

### Minor Changes

- 🏗️ **require-changeset:** Drop `ChangesetConfig.isPrivateTagged`; `isReleased` loses its `isPrivateAllowed` parameter and reads `config.isPrivateVersioned` itself. Add `runChangesetJson`, which runs a changeset command with `--output`, hands its file to a `read` callback and removes the temp folder unless asked to keep it. (81787c8)

## 0.1.0

### Minor Changes

- ✨ **actions:** Share annotations, the release plan reader and the Node check between the kit's actions. (a84b5ec)
