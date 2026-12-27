# owner-approval

## 0.1.2

### Patch Changes

- Updated dependencies [8526c80, ff959b9]
  - actions-lib@0.3.0

## 0.1.1

### Patch Changes

- 🔧 **owner-approval:** Ignore letter case when matching the PR's branch with `version-branch`, as GitHub's `==` does in a job's `if:`. An unapproved PR from a branch such as `Changeset-Release/main` passed the check as skipped; it now needs the approval like any version PR. (b611376)
- 🔧 **owner-approval:** Ignore spaces at either end of both names when matching the PR's branch with `version-branch`. An unapproved PR from a version branch whose name starts or ends in a space git allows, such as a no-break space, passed the check as skipped; it now needs the approval like any version PR. (664d100)

## 0.1.0

### Minor Changes

- ✨ **actions:** Add the owner-approval action, which fails the version PR until a named approver approves its head commit with a review. (c892e8d)
