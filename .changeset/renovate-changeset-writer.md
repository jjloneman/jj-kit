---
"require-changeset": patch
---

Add `src/write-changeset.ts`, which jj-kit's own Renovate runs as a post-upgrade task to write the changeset a shipping Renovate branch needs, from the same analysis the check runs; the action's inputs and behavior don't change.
