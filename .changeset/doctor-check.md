---
"@jjloneman/jj-kit-doctor": minor
---

Add `--check`, which exits 1 when a piece the repo could use is missing, for a repo's own `check` script and CI. A repo lists each piece it leaves out on purpose in its root `package.json`'s `jj-kit.skip`, by the name the report prints, with a reason; a skipped piece passes and gets a fifth state, `skipped`, and a skip with no reason, or one that no longer applies, fails. The check looks up no versions, so it never fails on an outdated piece. `--json` gains `failures`, and a crash now exits 2.
