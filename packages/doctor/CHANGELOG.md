# @jjloneman/jj-kit-doctor

## 0.2.0

### Minor Changes

- ✨ **doctor:** Add `--check`, which exits 1 when a piece the repo could use is missing, for a repo's own `check` script and CI. A repo lists each piece it leaves out on purpose in its root `package.json`'s `jj-kit.skip`, by the name the report prints, with a reason; a skipped piece passes and gets a fifth state, `skipped`, and a skip with no reason, or one that no longer applies, fails. The check looks up no versions, so it never fails on an outdated piece. `--json` gains `failures`, and a crash now exits 2. (e444063)
- ✨ **vitest-config:** Report on `@jjloneman/jj-kit-vitest-config`, which any repo with Vitest could use. `--check` fails in such a repo until it adopts the package or lists it in `jj-kit.skip` with a reason. (0e666d1)

## 0.1.0

### Minor Changes

- ✨ **doctor:** Add the `jj-kit-doctor` command, which a repo runs on itself to list every kit package, action and reusable workflow as in use, outdated, missing or not applicable, with the next step for each and a link to its setup. It changes no file, prints JSON with `--json`, and marks the public-only pieces as not applicable with `--private`. (efc2b6e)
