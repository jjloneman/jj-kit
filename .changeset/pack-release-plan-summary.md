---
"pack-release": patch
---

A release plan whose changesets carry no `summary` now fails the run, since the shared `parseReleasePlan` requires one of each changeset.
