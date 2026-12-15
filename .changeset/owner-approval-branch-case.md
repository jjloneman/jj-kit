---
"owner-approval": patch
---

Ignore letter case when matching the PR's branch with `version-branch`, as GitHub's `==` does in a job's `if:`. An unapproved PR from a branch such as `Changeset-Release/main` passed the check as skipped; it now needs the approval like any version PR.
