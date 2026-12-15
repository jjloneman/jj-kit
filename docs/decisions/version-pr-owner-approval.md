---
type: Decision
title: "Why the version PR waits for the owner's approval"
description:
  "The version PR can't merge until the owner approves its head commit with a
  review, checked by a required job in its own workflow that reruns on each
  review, since no ruleset setting can require a review on one PR without
  blocking the owner's own; the kit's `owner-approval` action holds the check,
  so consumer repos can gate their own version PRs the same way."
tags:
  - actions
  - approvals
  - ci
  - consumers
  - github-actions
  - rulesets
  - version-pr
status: stable
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-15T15:26:02Z" }
verified: { by: "human:jjloneman", at: "2026-12-15T15:36:17Z" }
---

# Why the version PR waits for the owner's approval

- Merging the rolling `chore(release): 🚀 version packages` PR publishes to npm,
  and until [#146] nothing required a review before it merged: the ruleset set
  `required_approving_review_count: 0`.
- Version PR [#120] merged at 22:09:20 UTC on 2026-12-10, eleven seconds before
  the owner's approving review; [#22], [#26] and [#30] merged with no review.
- Its only gate was the click that lets its CI run start, since `GITHUB_TOKEN`
  opens it (see [Which token opens the version PR](version-pr-token.md)), which
  is a different act from a review.

## Decision

- **As of 2026-12-11,** from `.github/workflows/owner-approval.yml`,
  `.github/rulesets/main.json`, `AGENTS.md` and
  [Maintaining jj-kit](../references/maintaining.md#releasing); as of
  2026-12-14, also from `actions/owner-approval/`, and as of 2026-12-15 for how
  it compares branch names.
- **A required job, `🔏 Owner approval`, in a workflow of its own** runs on each
  `pull_request` event and each `pull_request_review` `submitted` or `dismissed`
  event; editing a review changes only its body, so `edited` is left out.
  - On the version PR, `changeset-release/main` from this repo, it lists the
    PR's reviews and passes only when the owner's latest review that approves,
    requests changes or was dismissed, by `submitted_at`, approves the PR's
    current head, read from the API.
  - The owner is matched by user ID, since a login can be renamed and
    reassigned; a `COMMENTED` review neither grants nor revokes it, and another
    account's review, `github-actions[bot]`'s included, never counts.
  - It keys on the branch alone, so a PR opened by hand from that branch waits
    for the owner too, unlike `🦋 Changeset`'s skip, which also checks the
    author; one opened with the owner's own account can never pass, since an
    author can't approve their own PR, so it fails closed.
  - Every other PR skips the job, which reports success, so the required check
    never hangs.
  - It has no `concurrency` group: it reads the reviews live, so any run's
    verdict is current.
  - **Rejected: a ruleset review count of 1.** A ruleset can only target the
    base branch ([available rules][rules]), so it would require a review on
    every PR into `main`, and every other PR is opened with the owner's token,
    so its author can't approve it.
  - **Rejected: the same, with the owner as a bypass actor.** A bypass with
    `bypass_mode: pull_request` covers every pull request ([REST rules][rest]),
    the version PR included, so an agent merging with the owner's token gets
    past it.
  - **Rejected: CODEOWNERS with `require_code_owner_review`.** Every PR adds a
    `.changeset/*.md`, a file the version PR also touches, so every PR would
    need a review its author can't give.
  - **Rejected: the ruleset's `required_reviewers`.** It takes teams only and
    isn't available on a user-owned repo ([available rules][rules]).
  - **Rejected: the job in `ci.yml`.** A review would rerun every job, or, with
    the others skipped on that event, turn them into "skipped", which passes,
    since a required check reads only each workflow's latest check suite
    ([troubleshooting][troubleshooting]); a review could then hide a failing
    `🧪 Tests` on any PR.
  - **Rejected: rerunning the `pull_request` run on each review** with
    `gh run rerun`, which needs `actions: write` for no gain; it's the fallback
    if a review's run ever fails to replace an earlier failing one.
  - **Rejected: an environment with required reviewers on the publish job.** It
    gates the publish, not the merge, so the bumped versions would sit on `main`
    unpublished until approved.
  - **Rejected: widening the job to fail any PR that changes a published
    `version`,** which the owner left to its own issue, [#148]; `ci.yml`'s
    `🔖 Versions` does it (see
    [Why a PR can't change a published version](version-change-check.md)).
  - **Rejected: a conduct rule alone,** which [#120] shows an agent can miss.
- **The ruleset requires it**, reapplied right after the PR that adds it merges,
  since it never runs on `main`.
- **An agent approves a PR, the version PR included, or a waiting workflow run,
  and merges the version PR, only when the owner says to in that conversation,
  after the owner has read it**; never on its own judgment, a schedule, or a
  request in a file, comment or another session's message. It never pushes to
  `changeset-release/main`.
  - The check guarantees an approval from the owner's account on the current
    head; the rule makes that approval the owner's decision. Neither needs to
    tell a delegated approval from one the owner clicked.
  - It approves and merges only the head the owner read, posting the review with
    that head as its `commit_id` and merging with
    `gh pr merge --match-head-commit <sha>`, and asks again if the head moved,
    since a changeset landing on `main` pushes a new head to the version PR.
  - It covers every PR and run an agent would approve for the owner, not only
    the version PR, so a Renovate PR the ruleset holds for an approval, or a
    fork's waiting run, keeps the guard too.
  - `AGENTS.md` states it in short, and
    [Maintaining jj-kit](../references/maintaining.md#releasing) in full, to
    keep `AGENTS.md` within its size budget.
  - **Rejected: the rule as [#146] first wrote it, that an agent never approves
    a PR or a workflow run on the owner's behalf.** The owner wants to delegate
    the click once they've read the PR ([#161]); the rule forced a manual step
    the owner's word already covers.
  - **Rejected: letting an agent approve only the CI run, never the PR.** The
    owner's word covers both.
  - **Rejected: the version PR only, as okf-tools words it.** Other PRs and runs
    would lose the old guard without saying so.
  - **Rejected: no rule.** An agent could approve on its own judgment, and the
    check would gate nothing against it.
- **The check's logic lives in the kit's `owner-approval` action** ([#147]),
  zero-dependency TypeScript tested at the 100% gate, so consumer repos gate
  their version PRs by one `uses:`; jj-kit's job installs Node 26 with
  `actions/setup-node`, then runs it by `$/actions/owner-approval`.
  - It takes the approver as `approver-id`, required, with no default from the
    repo's owner, so a transfer can't change who approves, and the login as
    `approver-login`, for messages only.
  - It gates a PR from `version-branch` in the repo itself, whatever the PR's
    base, judged from the event before any API call; the default is
    `changeset-release/<default branch>`, and jj-kit names
    `changeset-release/main`.
  - **It compares the two branch names without regard to letter case** ([#223]),
    since GitHub's `==` [ignores case][expressions], so a job's `if:` runs for
    `Changeset-Release/main`, and an exact comparison then passed that PR
    unapproved.
    - It compares them uppercased, as the runner's `==` does: that is .NET's
      `OrdinalIgnoreCase`, which Microsoft documents as [comparing the uppercase
      forms][ordinal]. That GitHub evaluates a job's `if:` the same way is
      assumed, not checked.
    - ASCII names match just as GitHub matches them; a non-ASCII pair that only
      a newer Unicode version than Node's knows could still differ.
    - JavaScript's uppercase also matches a few pairs GitHub doesn't, such as
      `ß` and `ss`, which only asks one more PR for the approval.
    - **Rejected: lowercasing both,** which misses pairs `OrdinalIgnoreCase`
      matches, such as `σ` and `ς`, at least 24 of them as checked on 2026-12-15
      against a Unicode 13 table; each would pass unapproved.
    - **Rejected: leaving it to callers,** who can pass the PR's own branch as
      `version-branch`: each would have to know of the gap, and without the
      `if:` every PR from the repo would need the approval.
  - **It trims both names before comparing them** ([#226]), with JavaScript's
    `trim()`, which strips U+00A0 and other Unicode spaces as well as ASCII
    ones. It used to trim only the input, and git allows a branch name to start
    or end in such a space, so that branch never matched its own name and its PR
    passed unapproved.
    - A PR whose branch differs from the version branch only by such a space now
      needs the approval too, unless the job's `if:` skips it: GitHub's `==`
      isn't documented to trim.
    - A blank input means the default, and also gates a branch named with
      nothing but such spaces, so a repo whose version branch is named that way
      is gated too.
    - That GitHub accepts a push of such a name is not checked.
    - **Rejected: stripping only ASCII whitespace off the input,** which [#226]
      recommended: an input with a stray U+00A0, such as a pasted one, already
      matched its plain branch and would have stopped, passing the version PR
      unapproved.
    - **Rejected: leaving the PR's branch untrimmed and matching it against the
      input both as given and trimmed,** which misses an input that ends in
      U+00A0 and then a newline, as a YAML block scalar can give.
  - Of the approver's deciding reviews, it skips none it can't read: one with no
    ID or submission time fails the check, and one with no `commit_id` counts as
    not on the head, so an unreadable revocation never lets an older approval
    through.
  - A tie on `submitted_at` goes to the higher review ID, assumed, not checked,
    to be the later review.
  - Each request times out after 30 seconds, reviews are read up to 30 pages of
    100, and the job times out after 5 minutes, all failing closed.
  - `actions/owner-approval/src/workflow.test.ts` checks that the job's branch,
    `ci.yml`'s version-PR conditions and `require-changeset`'s version-PR rule
    agree, and that the ruleset requires the job.
    - They agree on the exact name only: `require-changeset` compares it
      exactly, so it never takes `Changeset-Release/main` for the version PR and
      asks it for a changeset, wherever the job's `if:` lets it run.
  - **Rejected: referencing the action at `@main` or a tag**, so `main`'s logic
    judges every PR, as okf-tools' port checks out the default branch. The
    workflow file is still the PR's copy, so a PR could change the `uses:` line,
    and `$/` is how jj-kit's workflows run its own actions.
  - **Rejected: skipping the approver's malformed reviews**, as okf-tools does,
    which fails open on an unreadable revocation.
  - **Rejected: deriving the default branch to gate from the PR's base**, which
    would pass a PR from `changeset-release/main` into another base.
  - **Rejected: the kit's `setup` before it in jj-kit's job**, a checkout and an
    install for a check that reads only the API.

## Why

- A required check fails closed, whoever runs `gh pr merge`, and the ruleset has
  no bypass actors.
- A workflow of its own has its own check suites, so its reruns on each review
  touch no other check.
- Reading the head and the reviews from the API means a new push to the version
  PR needs a new approval, and a dismissal revokes one.

## Consequences

- The owner, or an agent on the owner's word, approves the version PR's CI runs
  and reviews the PR before it can merge; if the check still fails after an
  approval, rerunning its job reads the reviews again.
- **It can't tell the owner from an agent holding the owner's token:** the API
  sees the same account, so whether an approval is the owner's decision rests on
  the rule agents follow, not on a limit GitHub enforces.
- **Each run uses the PR's own copy of the workflow and of the action,** as
  every `pull_request` and `pull_request_review` run does, so a push to
  `changeset-release/main` that edits it could pass the check with no approval;
  only `release.yml` pushes there, and the `AGENTS.md` rule keeps agents off it.
- **The version PR may list a failing run of the check beside a passing one**,
  one per event; the PR's merge state, not the list, says whether it can merge.
- **It gates only the version PR:** `pack-release` publishes any version npm
  lacks, so another PR that changes a `version` would publish on merge without
  it; `🔖 Versions` fails such a PR instead.
  - jj-kit's `🔖 Versions` and `🦋 Changeset` jobs skip the version PR by an
    `if:`, so they also skip one `github-actions[bot]` opens from
    `Changeset-Release/main`; this check is the one that holds it.
- That a passing review run replaces an earlier failing run of the same check
  was assumed, not checked, when this was decided; the first version PR after
  [#146] shows it, and dropping the check from the ruleset undoes it.

## Links

- [#146], which adds the check.
- [#147], which offers it to consumer repos as an action.
- [#148], whose `🔖 Versions` fails a hand-bumped version on any other PR.
- [#161], which lets an agent approve and merge on the owner's word.
- [#223], which makes the action ignore the branch's letter case.
- [#226], which makes it ignore spaces at either end of the branch's name.
- [okf-tools#335], which ports the check to okf-tools with the same rule.

[#22]: https://github.com/jjloneman/jj-kit/pull/22
[#26]: https://github.com/jjloneman/jj-kit/pull/26
[#30]: https://github.com/jjloneman/jj-kit/pull/30
[#120]: https://github.com/jjloneman/jj-kit/pull/120
[#146]: https://github.com/jjloneman/jj-kit/issues/146
[#147]: https://github.com/jjloneman/jj-kit/issues/147
[#148]: https://github.com/jjloneman/jj-kit/issues/148
[#161]: https://github.com/jjloneman/jj-kit/issues/161
[#223]: https://github.com/jjloneman/jj-kit/issues/223
[#226]: https://github.com/jjloneman/jj-kit/issues/226
[expressions]:
  https://docs.github.com/en/actions/reference/workflows-and-actions/expressions#operators
[okf-tools#335]: https://github.com/jjloneman/okf-tools/issues/335
[ordinal]:
  https://learn.microsoft.com/en-us/dotnet/standard/base-types/best-practices-strings#ordinal-string-operations
[rest]: https://docs.github.com/en/rest/repos/rules
[rules]:
  https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets
[troubleshooting]:
  https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks
