# @jjloneman/create-jj-kit

## 0.1.0

### Minor Changes

- ✨ **create:** Add `pnpm create @jjloneman/jj-kit <name>`, which starts a new repo with every piece of the kit that fits it, public or private, with or without code, published to npm or not, so its `pnpm check` passes before the first commit. With `--github` it also commits, pushes and sets the repo up on GitHub: merge settings, labels and, for a public repo, the ruleset. A run that fails is finished by running the same command again. (b339bf7)

### Patch Changes

- Updated dependencies [3833b7e, b339bf7, f4a6de8]
  - @jjloneman/jj-kit-doctor@0.3.0
