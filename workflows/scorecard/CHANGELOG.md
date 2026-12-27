# scorecard

## 0.1.1

### Patch Changes

- ⬆️ **actions:** Update `actions/setup-node`, `changesets/action` and `github/codeql-action`. (c8387a2)

## 0.1.0

### Minor Changes

- ✨ **scorecard:** Offer OpenSSF Scorecard as a reusable workflow: a public repo calls `jjloneman/jj-kit/.github/workflows/scorecard.yml@<sha> # scorecard@<x.y.z>` at job level, granting `id-token: write` and `security-events: write`, and the run publishes its result to api.scorecard.dev and uploads the SARIF to code scanning, with each step locked by jj-kit's own workflow lockfile. (33a9065)
