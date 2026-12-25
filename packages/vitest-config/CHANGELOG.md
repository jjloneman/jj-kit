# @jjloneman/jj-kit-vitest-config

## 0.1.0

### Minor Changes

- ✨ **vitest-config:** Add the package: `createConfig` builds a repo's Vitest config with a 100% coverage gate. It fails when a coverage glob matches no file, when a file is left out with no reason, and when a run with `--coverage` measured nothing, all of which Vitest passes. (0e666d1)
