# @jjloneman/jj-kit-changesets-changelog

## 0.1.4

### Patch Changes

- ✨ **require-changeset:** The README says a summary never writes its own gitmoji, scope or `**Breaking:**`, and that the kit's `require-changeset` action fails one that does. (8526c80)

## 0.1.3

### Patch Changes

- ✨ **readme-badges:** The README's badge row is now written by `jj-kit-readme-badges`, between two marker comments, from a `jj-kit.badges` key in `package.json`; on `jj-kit-git-hooks` the pnpm badge shows only `MAJOR.MINOR.PATCH`, as the root README's does. (6fc1323)

## 0.1.2

### Patch Changes

- 📝 **repo:** The README opens with a row of shields.io badges, sorted by label: CI, coverage, downloads, GitHub, last updated, license, node, npm, OKF, each required peer, provenance and unpacked size, plus types where the package ships them and pnpm on `jj-kit-git-hooks`. (14a6310)

## 0.1.1

### Patch Changes

- 🏗️ **repo:** Renamed from `@jjloneman/kit-changesets-changelog`, whose last version is 0.1.0; its warnings now open with `[jj-kit-changesets-changelog]`. (413aaff)

## 0.1.0

### Minor Changes

- ✨ **changesets-changelog:** Add the formatter: each line takes the gitmoji and scope of the commit that added its changeset, and dependency bumps get an `Updated dependencies` line with one sub-item per package. (4ce0889)
