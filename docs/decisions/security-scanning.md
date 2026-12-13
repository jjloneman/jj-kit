---
type: Decision
title: How jj-kit scans its own security
description:
  OpenSSF Scorecard runs in its own `scorecard.yml` on pushes to `main` and
  weekly, publishing its score for a shields.io badge in the root README, and
  CodeQL runs through GitHub's default setup with no workflow file; neither is a
  required check, and the failing Scorecard checks a solo maintainer can't or
  needn't fix are accepted, not traded for a score; a root `SECURITY.md` sends
  reporters to GitHub's private vulnerability reporting.
tags:
  - badges
  - ci
  - code-scanning
  - github-actions
  - permissions
  - renovate
  - rulesets
  - scorecard
  - security-policy
  - supply-chain
  - workflow-lockfile
sources:
  - id: codeql-default-setup
    resource: https://docs.github.com/en/code-security/code-scanning/enabling-code-scanning/configuring-default-setup-for-code-scanning
    title: GitHub Docs, configuring default setup for code scanning
  - id: github-events
    resource: https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#branch_protection_rule
    title: GitHub Docs, events that trigger workflows
  - id: scorecard-action
    resource: https://github.com/ossf/scorecard-action
    title: ossf/scorecard-action, README
  - id: scorecard-checks
    resource: https://github.com/ossf/scorecard/blob/main/docs/checks.md
    title: OpenSSF Scorecard, checks
  - id: scorecard-policy
    resource: https://github.com/ossf/scorecard/blob/main/checks/raw/security_policy.go
    title: OpenSSF Scorecard, the Security-Policy check's source
  - id: scorecard-verifier
    resource: https://github.com/ossf/scorecard-infra/blob/main/api/app/server/verify_workflow.go
    title: ossf/scorecard-infra, the publish API's workflow verifier
status: stable
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-13T04:18:14Z }
verified: { by: human:jjloneman, at: 2026-12-11T00:50:32Z }
---

# How jj-kit scans its own security

- jj-kit is built around supply-chain practices, such as pinned actions,
  `permissions: {}`, a ruleset on `main` and npm trusted publishing, but nothing
  outside the repo graded them.
- Nothing analyzed the TypeScript or the workflows for vulnerable code either.
- The owner asked for a security scan with a public badge in [#144].

## Decision

- **As of 2026-12-10**, from `.github/workflows/scorecard.yml`, the root
  `README.md` and the repository's settings that day, except where a bullet
  gives its own date.

### OpenSSF Scorecard

- **`ossf/scorecard-action` runs in a workflow of its own, `scorecard.yml`**,
  adapted from the action's `examples/scorecard.yml`[^scorecard-action].
  - It runs on `push` to `main` and a weekly `schedule`, the triggers the action
    supports, so it never runs on a PR.
  - **It leaves out the example's `branch_protection_rule` trigger**, which
    GitHub documents for classic branch protection rules, with no workflow
    trigger for rulesets[^github-events].
    - As of 2026-12-13, the one change to the ruleset on `main` since the
      trigger landed, adding the `🔖 Versions` required check at
      2026-12-13T03:21:36Z, started no `branch_protection_rule` run ([#156]).
    - So a ruleset edit reaches Branch-Protection at the next push to `main` or
      the weekly run.
    - **Rejected: keeping it as harmless**, a trigger that never fires and reads
      as though a ruleset edit refreshes the score.
  - Its one job, `🛡️ Scorecard`, holds `id-token: write`, to sign the results it
    publishes, and `security-events: write`, to upload its SARIF to the Security
    tab, under a top-level `permissions: {}`.
  - It keeps the example's `cache-mode: none`, its `concurrency` group that
    cancels an older run on the same ref, and its `always()` upload steps, so a
    rejected publish still uploads the results.
    - Unlike `ci.yml`, which never cancels a `main` run, a newer Scorecard run
      supersedes an older one, since each grades the repo as it stands; a
      cancelled run's code-scanning upload then fails on a missing
      `results.sarif`, and its artifact upload only warns, which is noise only.
  - Its third-party actions are exact tags that `actions.lock` pins, as in every
    jj-kit workflow (see [How the actions' own dependencies are pinned]).
- **It publishes its results** (`publish_results: true`), which the badge needs,
  with `fail_on_publish_error: true`, so a rejected publish fails the run
  instead of only warning; a network error or a 5xx still only
  warns[^scorecard-action].
  - The publish API rejects results from a workflow that breaks its rules: no
    top-level `env`, `defaults` or write permission, no `run` step, and only
    checkout, upload-artifact, codeql-action's `upload-sarif`, scorecard-action
    and harden-runner in the job, so it can't be a `ci.yml`
    job[^scorecard-action].
  - Its verifier runs the imposter-commit check only on a 40-character SHA, so
    an exact tag passes, and rejects any workflow-syntax diagnostic but
    `cache-mode: none`[^scorecard-verifier].
  - **Rejected: `publish_results: false`**, which keeps the Security tab's
    findings but loses the badge and the public result.
- **The root README shows its score** through shields.io's `ossf-scorecard`
  route, linking to Scorecard's viewer (see [Which badges the READMEs show]).
  - It reads "invalid repo path" until the first run on `main` publishes.
  - **Rejected: `api.scorecard.dev`'s own badge**, the action's README snippet,
    which shows the same score in a look unlike the rest of the row, all
    shields.io.
  - **Rejected: the Scorecard team's weekly scan of popular repos alone**, which
    had no result for jj-kit, the API returning 404.
- **Rejected: Scorecard as a `ci.yml` job**, which the publish rules forbid, as
  above.

### CodeQL

- **CodeQL runs through GitHub's default setup**, a repository setting with no
  workflow file, on PRs, pushes to `main` and weekly[^codeql-default-setup].
  - It covers the `actions` and `javascript-typescript` languages, which
    `code-scanning/default-setup` listed for jj-kit; the shell scripts are out
    of its reach.
  - It's the owner's step in Settings, never an agent's, as a settings change.
  - It fills Scorecard's `SAST` check, which looks for code-scanning checks on
    recent merged PRs[^scorecard-checks].
  - Whether the repository's "Require lockfile" policy blocks default setup's
    dynamic workflow is unchecked: check its first run once it's on.
  - **Rejected: CodeQL advanced setup**, a `codeql.yml`, which is more to pin
    and maintain for the same two languages.
- **Rejected: Snyk**, which needs an account and a token in the repo's secrets,
  overlaps Dependabot's npm advisories, and whose public badge read `monitored`
  on 2026-12-10 for a repo no Snyk account monitors.
- **Rejected: a Socket.dev badge in the root README**, which scores one npm
  package's dependencies, not the repo.

### Not a required check

- **`🛡️ Scorecard` isn't a required check**: it never runs on a PR, so every PR
  would wait on it forever, as `release.yml`'s jobs would.
- **Neither is CodeQL's**: the ruleset has no bypass actors, so a CodeQL outage
  would block every PR; a code-scanning merge rule is a separate decision.

### Security policy

- **As of 2026-12-11**, a root `SECURITY.md` names GitHub's private
  vulnerability reporting form as the one channel, which [#145] adds.
  - It covers the npm packages, the actions and the Renovate presets, and
    supports the latest release of each, and `main` for the presets.
  - It promises an acknowledgement within 14 days and a fix or a plan within 90,
    best effort, which a solo maintainer can keep.
  - Private vulnerability reporting is a repository setting, the owner's step;
    until it's on, a reporter likely finds no form at the link, which is
    unchecked, since only a non-maintainer's view shows it.
  - A reporter without a GitHub account opens a public issue asking for a
    private contact, with no details.
- Scorecard's Security-Policy check reads `SECURITY.md`, `.github/SECURITY.md`
  or `docs/SECURITY.md` in the repo, and only with none falls back to the
  owner's `.github` repo; it scores 6 for a link or an email, 3 for text beyond
  them and 1 for a number or the words disclosure or
  vulnerability[^scorecard-policy].
- **Rejected: an email address**, which publishes a personal address; the form's
  link earns the same points.
- **Rejected: a policy in a `.github` profile repo**, which would cover the
  owner's other repos too, a separate decision; jj-kit has none to fall back to.

### The Scorecard checks

- **Estimated by hand from the check docs**[^scorecard-checks] before the first
  run, with what jj-kit does about each that fails:

| Check                  | Estimate     | Pick                                                                                |
| ---------------------- | ------------ | ----------------------------------------------------------------------------------- |
| Binary-Artifacts       | pass         | —                                                                                   |
| Branch-Protection      | about 3 to 4 | accept: the ruleset asks for no approvals, since a solo owner can't approve own PRs |
| CI-Tests               | pass         | —                                                                                   |
| CII-Best-Practices     | 0            | leave: a bestpractices.dev self-assessment is the owner's call                      |
| Code-Review            | 0            | accept: a solo maintainer                                                           |
| Contributors           | low          | accept                                                                              |
| Dangerous-Workflow     | pass         | —                                                                                   |
| Dependency-Update-Tool | 0 or pass    | fixed by `renovate.json5` ([#153]), which the check reads alone                     |
| Fuzzing                | 0            | accept: config packages, little to fuzz                                             |
| License                | pass         | —                                                                                   |
| Maintained             | 0            | leave: the repo is under 90 days old until 2027-02-23                               |
| Packaging              | unknown      | leave: publishing runs inside a composite action                                    |
| Pinned-Dependencies    | low          | accept: never trade the lockfile design for a score                                 |
| SAST                   | 0 or pass    | fixed by CodeQL default setup                                                       |
| SBOM                   | 0            | accept: npm provenance covers what consumers check                                  |
| Security-Policy        | 0            | fixed by `SECURITY.md` ([#145]), expected 10                                        |
| Signed-Releases        | inconclusive | leave: the provenance is on npm, not the GitHub releases                            |
| Token-Permissions      | high         | —                                                                                   |
| Vulnerabilities        | unknown      | —                                                                                   |
| Webhooks               | inconclusive | —                                                                                   |

- **Pinned-Dependencies flags an exact-tag `uses:` even when the lockfile pins
  it** ([scorecard#5533]); support is in the open [scorecard#5247], and a tag on
  an immutable release counts as pinned[^scorecard-checks].
  - Its SARIF alerts in the Security tab are dismissed as "won't fix", or left,
    until a Scorecard release reads the lockfile.
- **The action's image is pinned by tag, not digest**, and runs with
  `id-token: write`; that's accepted in [How the actions' own dependencies are
  pinned].

## Why

- Scorecard grades the practices jj-kit is built around, for free, with no
  account or token, and its badge shows that work to a reader of the README.
- CodeQL analyzes the code and the workflows, which Scorecard doesn't, and is
  what Scorecard's `SAST` check looks for.
- Default setup needs no file to pin or maintain.
- The checks a solo maintainer can't pass, such as Code-Review, stay failing
  rather than being gamed, and the lockfile stays the pinning design even though
  Scorecard can't read it yet.

## Consequences

- The badge starts low, around 4 to 5 out of 10 by the estimates above, and
  rises as Maintained clears and [#145] lands.
- A rejected publish fails the run on `main`, and fixing it takes a PR; the
  badge reads "invalid repo path" meanwhile.
- After the first run, compare its per-check scores with the table, and update
  this record where they differ.
- A job added to `scorecard.yml` must keep within the publish rules, or the
  badge stops updating.

## Links

- [#144], which adds Scorecard and CodeQL.
- [#145], which adds the security policy, `SECURITY.md`.
- [#153], which readies jj-kit for the central Renovate runner.
- [#156], which checks whether a ruleset edit fires `branch_protection_rule`.

[^codeql-default-setup]:
    GitHub's default setup picks the languages and runs on pushes, PRs and a
    weekly schedule, with no workflow file in the repo.

[^github-events]:
    The `branch_protection_rule` section says it runs when branch protection
    rules change, linking to classic protected branches, and the page lists no
    event for rulesets. Read 2026-12-13.

[^scorecard-action]:
    The action's README lists `push` and `schedule` on the default branch as
    supported triggers, and its Workflow Restrictions and When publishing fails
    sections give the publish rules.

[^scorecard-checks]:
    Each check's docs say what it looks for and how it scores; read 2026-12-10.

[^scorecard-policy]:
    Read in `ossf/scorecard`'s `checks/raw/security_policy.go` and
    `checks/evaluation/security_policy.go` on 2026-12-11.

[^scorecard-verifier]:
    Read at `ossf/scorecard-infra` commit `0e16c86` on 2026-12-10, with
    `verify_diagnostics.go` beside it allowing `cache-mode: none`.

[How the actions' own dependencies are pinned]: action-pins.md
[Which badges the READMEs show]: readme-badges.md
[#144]: https://github.com/jjloneman/jj-kit/issues/144
[#145]: https://github.com/jjloneman/jj-kit/issues/145
[#153]: https://github.com/jjloneman/jj-kit/issues/153
[#156]: https://github.com/jjloneman/jj-kit/issues/156
[scorecard#5247]: https://github.com/ossf/scorecard/pull/5247
[scorecard#5533]: https://github.com/ossf/scorecard/issues/5533
