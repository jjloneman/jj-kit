---
"@jjloneman/jj-kit-vitest-config": minor
---

Add the package: `createConfig` builds a repo's Vitest config with a 100% coverage gate. It fails when a coverage glob matches no file, when a file is left out with no reason, and when a run with `--coverage` measured nothing, all of which Vitest passes.
