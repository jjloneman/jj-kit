---
"owner-approval": patch
---

Ignore spaces at either end of both names when matching the PR's branch with `version-branch`. An unapproved PR from a version branch whose name starts or ends in a space git allows, such as a no-break space, passed the check as skipped; it now needs the approval like any version PR.
