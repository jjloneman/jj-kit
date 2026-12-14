---
"scorecard": minor
---

Offer OpenSSF Scorecard as a reusable workflow: a public repo calls `jjloneman/jj-kit/.github/workflows/scorecard.yml@<sha> # scorecard@<x.y.z>` at job level, granting `id-token: write` and `security-events: write`, and the run publishes its result to api.scorecard.dev and uploads the SARIF to code scanning, with each step locked by jj-kit's own workflow lockfile.
