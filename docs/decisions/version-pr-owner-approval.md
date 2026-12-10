---
type: Decision
title: Why the version PR waits for the owner's approval
description:
  The version PR can't merge until the owner approves its head commit with a
  review, checked by a required job in its own workflow that reruns on each
  review, since no ruleset setting can require a review on one PR without
  blocking the owner's own.
tags:
  - approvals
  - ci
  - github-actions
  - rulesets
  - version-pr
status: stable
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-10T22:41:05Z }
verified: { by: human:jjloneman, at: 2026-12-10T22:50:43Z }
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

- **As of 2026-12-10,** from `.github/workflows/owner-approval.yml` and
  `.github/rulesets/main.json`.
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
  - Its step sets `shell: bash`, which adds `-o pipefail`, so a review page `gh`
    fails to fetch fails the step rather than passing on the pages before it.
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
    `version`,** which the owner left to its own issue, [#148].
  - **Rejected: a conduct rule alone,** which [#120] shows an agent can miss.
- **The ruleset requires it**, reapplied right after the PR that adds it merges,
  since it never runs on `main`.
- **An agent never approves a PR or a workflow run on the owner's behalf, the
  version PR's included, and never pushes to `changeset-release/main`**, written
  in `AGENTS.md`.

## Why

- A required check fails closed, whoever runs `gh pr merge`, and the ruleset has
  no bypass actors.
- A workflow of its own has its own check suites, so its reruns on each review
  touch no other check.
- Reading the head and the reviews from the API means a new push to the version
  PR needs a new approval, and a dismissal revokes one.

## Consequences

- The owner approves the version PR's CI runs and reviews the PR before it can
  merge; if the check still fails after an approval, rerunning its job reads the
  reviews again.
- **It can't tell the owner from an agent holding the owner's token:** the API
  sees the same account, so the approval is a rule agents follow, not a limit
  GitHub enforces.
- **Each run uses the PR's own copy of the workflow,** as every `pull_request`
  and `pull_request_review` run does, so a push to `changeset-release/main` that
  edits it could pass the check with no approval; only `release.yml` pushes
  there, and the `AGENTS.md` rule keeps agents off it.
- **The version PR may list a failing run of the check beside a passing one**,
  one per event; the PR's merge state, not the list, says whether it can merge.
- **It gates only the version PR:** `pack-release` publishes any version npm
  lacks, so another PR that changes a `version` publishes on merge without it,
  until [#148] lands.
- That a passing review run replaces an earlier failing run of the same check
  was assumed, not checked, when this was decided; the first version PR after
  [#146] shows it, and dropping the check from the ruleset undoes it.

## Links

- [#146], which adds the check.
- [#147], which offers it to consumer repos as an action.
- [#148], which covers hand-bumped versions.

[#22]: https://github.com/jjloneman/jj-kit/pull/22
[#26]: https://github.com/jjloneman/jj-kit/pull/26
[#30]: https://github.com/jjloneman/jj-kit/pull/30
[#120]: https://github.com/jjloneman/jj-kit/pull/120
[#146]: https://github.com/jjloneman/jj-kit/issues/146
[#147]: https://github.com/jjloneman/jj-kit/issues/147
[#148]: https://github.com/jjloneman/jj-kit/issues/148
[rest]: https://docs.github.com/en/rest/repos/rules
[rules]:
  https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets
[troubleshooting]:
  https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks
