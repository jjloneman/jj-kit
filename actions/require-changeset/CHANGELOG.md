# require-changeset

## 0.4.0

### Minor Changes

- ✨ **require-changeset:** Fail a changeset whose summary opens with a hand-written label, such as `✨ **scope:**`, a gitmoji alone or `**Breaking:**`, in a repo whose Changesets config names `@jjloneman/jj-kit-changesets-changelog` as its `changelog`, since that formatter adds the label itself and the line would show it twice. The error names the changeset and the text to delete. (8526c80)

### Patch Changes

- Updated dependencies [8526c80, ff959b9]
  - actions-lib@0.3.0

## 0.3.0

### Minor Changes

- ✨ **repo:** Support pins of the kit's own reusable workflows: `jj-kit/pinned-uses` passes `jjloneman/jj-kit/.github/workflows/<name>.yml@<sha> # <name>@<x.y.z>`, and `require-changeset` ships a file outside every package's folder with the package whose manifest lists it in `"jj-kit": { "ships": [...] }`. (166b412)

## 0.2.1

### Patch Changes

- ☁️ **renovate:** Add `src/write-changeset.ts`, which jj-kit's own Renovate runs as a post-upgrade task to write the changeset a shipping Renovate branch needs, from the same analysis the check runs; the action's inputs and behavior don't change. (ad4d187)
- 🔧 **renovate:** Say in the changeset writer's `yaml` CLI constant that Renovate keeps its version current, rather than naming the version in its comment. (0610566)
- Updated dependencies
  - actions-lib@0.2.0

## 0.2.0

### Minor Changes

- 🏗️ **require-changeset:** A Renovate PR now needs pnpm 10.26 or later: the check asks `pnpm pack --dry-run --ignore-scripts --ignore-pnpmfile` which files each package publishes, instead of copying npm's packing rules. (81787c8)

### Patch Changes

- 🏗️ **require-changeset:** Read both revisions' manifests, workspace file and Changesets config through one `git cat-file --batch`, instead of one `git show` per file. (81787c8)
- 🏗️ **require-changeset:** Count a submodule bump, or any file of a package whose `publishConfig.directory` lies outside it, as shipped; leave a deleted file or a Changesets config edit to the owner as any changeset; never count a single-package repo's pending changesets as shipped. (81787c8)
- Updated dependencies [81787c8]
  - actions-lib@0.2.0

## 0.1.0

### Minor Changes

- ✨ **actions:** Fail a pull request that adds no changeset, skipping the version PR and Renovate PRs that ship nothing. (a84b5ec)

### Patch Changes

- Updated dependencies [a84b5ec]
  - actions-lib@0.1.0
