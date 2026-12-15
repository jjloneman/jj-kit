---
type: Decision
title: "How jj-kit scans its own security"
description:
  "OpenSSF Scorecard runs in the kit's reusable `scorecard.yml`, which jj-kit
  calls from `scorecard-caller.yml` on pushes to `main` and weekly, as any
  public consumer calls it, publishing its score for a shields.io badge in the
  root README, and CodeQL runs through GitHub's default setup with no workflow
  file; neither is a required check, and the failing Scorecard checks a solo
  maintainer can't or needn't fix are accepted, not traded for a score; a root
  `SECURITY.md` sends reporters to GitHub's private vulnerability reporting."
tags:
  - actions
  - badges
  - ci
  - code-scanning
  - container-images
  - github-actions
  - npm
  - packages
  - permissions
  - pinning
  - releases
  - renovate
  - reusable-workflows
  - rulesets
  - scorecard
  - security-policy
  - supply-chain
  - version-pr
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
  - id: scorecard-aggregate
    resource: https://github.com/ossf/scorecard/blob/d7552fb3cdc05e9f6426177d3328887304fce554/pkg/scorecard/scorecard_result.go
    title: OpenSSF Scorecard, how the aggregate score is computed
  - id: scorecard-checks
    resource: https://github.com/ossf/scorecard/blob/main/docs/checks.md
    title: OpenSSF Scorecard, checks
  - id: scorecard-experimental
    resource: https://github.com/ossf/scorecard/blob/d7552fb3cdc05e9f6426177d3328887304fce554/internal/checkdef/definitions.go
    title: OpenSSF Scorecard, the check definitions and their experimental gate
  - id: scorecard-policy
    resource: https://github.com/ossf/scorecard/blob/main/checks/raw/security_policy.go
    title: OpenSSF Scorecard, the Security-Policy check's source
  - id: scorecard-releases
    resource: https://github.com/ossf/scorecard/blob/d7552fb3cdc05e9f6426177d3328887304fce554/probes/releasesAreSigned/impl.go
    title: OpenSSF Scorecard, the Signed-Releases check's release probe
  - id: scorecard-result
    resource: https://api.scorecard.dev/projects/github.com/jjloneman/jj-kit
    title: OpenSSF Scorecard API, jj-kit's published results
  - id: scorecard-sast
    resource: https://github.com/ossf/scorecard/blob/d7552fb3cdc05e9f6426177d3328887304fce554/checks/raw/sast.go
    title: OpenSSF Scorecard, the SAST check's source
  - id: scorecard-verifier
    resource: https://github.com/ossf/scorecard-infra/blob/main/api/app/server/verify_workflow.go
    title: ossf/scorecard-infra, the publish API's workflow verifier
status: stable
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-15T15:12:04Z" }
verified: { by: "human:jjloneman", at: "2026-12-15T15:25:47Z" }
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
    supports, so it never runs on a PR; as of 2026-12-14 these triggers sit in
    jj-kit's caller, `scorecard-caller.yml`, as the reusable-workflow bullet
    below says.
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
    rejected publish still uploads the results; as of 2026-12-14 the group's
    name is a literal, as the reusable-workflow bullet below says.
    - Unlike `ci.yml`, which never cancels a `main` run, a newer Scorecard run
      supersedes an older one, since each grades the repo as it stands; a
      cancelled run's code-scanning upload then fails on a missing
      `results.sarif`, and its artifact upload only warns, which is noise only.
  - Its third-party actions are exact tags that `actions.lock` pins, as in every
    jj-kit workflow (see [How the actions' own dependencies are pinned]).
- **As of 2026-12-14, `scorecard.yml` is a reusable workflow** ([#162]), on
  `workflow_call` alone, which every public repo of the owner's calls at job
  level, so a fix lands in one place and reaches each through a pin bump.
  - jj-kit calls it from `scorecard-caller.yml` by `./`, which holds the `push`
    and `schedule` triggers and grants the two permissions the called job
    declares, since a called workflow can only lower them.
  - A called workflow's `github` context is the caller's, so the checkout, the
    default-branch `if:` and the published result are the caller's repo.
  - **Its `concurrency` group is the literal `scorecard-${{ github.ref }}`**,
    since `github.workflow` there is the caller's, so the upstream example's
    `${{ github.workflow }}-${{ github.ref }}` would match a caller's own
    workflow-level group and cancel the caller's run.
  - Its steps stay exact tags, locked by jj-kit's own `actions.lock`, which
    covers a reusable workflow's dependencies for every caller; a consumer pins
    the call by SHA with its `# scorecard@<version>` comment, which the kit's
    Renovate preset updates.
  - A consumer's caller is named `scorecard.yml`, since `jj-kit-readme-badges`
    shows the badge only when that file exists; the caller it copies is in
    [Consuming the kit].
  - Moving jj-kit's run from `scorecard.yml` to `scorecard-caller.yml` may
    change the SARIF's code-scanning category, which follows the workflow and
    job (assumed, not checked), leaving the old analysis and its open alerts;
    the owner deletes a stale one from the repo's code-scanning settings after
    the first caller run.
  - **The publish API checks the called file**, fetched from the repo the
    signing certificate names, whose signer is the called workflow's
    `job_workflow_ref`[^scorecard-verifier]: its rules above, an imposter-commit
    check on each SHA-pinned step, any actionlint diagnostic but
    `cache-mode: none`, and the analyzed repo's own default branch.
  - **Rejected: a composite action under `actions/scorecard`**, since the
    verifier needs a step whose `uses` is `ossf/scorecard-action` in the job and
    rejects any other step, so the action's step fails both
    ways[^scorecard-verifier].
  - **Rejected: adding `workflow_call` beside the old triggers**, since on a
    `push` or `schedule` run every `inputs.*` is null, and jj-kit's runs
    wouldn't take the path the consumers' take.
  - **Rejected: a second reusable file beside jj-kit's own**, so jj-kit's runs
    would test a file consumers don't call.
  - **Rejected: a template each repo copies**, which leaves every repo's copy to
    drift and each fix to land once per repo.
  - **Rejected: a `publish-results` input for private repos**, which are out of
    the owner's Scorecard baseline and whose checkout would need a
    `contents: read` every public caller then grants.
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
  - It read "invalid repo path" until the first run on `main` published, at
    2026-12-11T00:04:30Z for `dd75ba1`[^scorecard-result]; as of 2026-12-15 it
    reads 5.9.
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
  - It runs two analyses, `actions` and `javascript-typescript`, which
    `code-scanning/default-setup` lists as `actions`, `javascript`,
    `javascript-typescript` and `typescript`; the shell scripts are out of its
    reach.
  - **As of 2026-12-13, it's on**: `code-scanning/default-setup` reads
    `configured`, with the `default` query suite and a weekly schedule, updated
    at 2026-12-13T23:01:27Z.
  - Turning it on is a settings change, so it's the owner's call, never an
    agent's on its own: on 2026-12-13 the owner asked an agent in chat to turn
    it on, which it did through the `code-scanning/default-setup` API.
  - **The "Require lockfile" policy didn't block its first run**, `CodeQL Setup`
    (run 49175964161, event `dynamic`, at `66ae8dd`), which ran
    `Analyze (actions)` and `Analyze (javascript-typescript)` to success and
    uploaded one analysis per language to `main`.
    - Nor a PR's: run 49177298212, at [#208]'s head `474bfd4`, ran both
      `Analyze` jobs to success the same day.
    - It leans on [How the actions' own dependencies are pinned] for the policy
      being on: the `actions/permissions` API shows no lockfile field, so its
      state today is unchecked.
  - It fills Scorecard's `SAST` check, which looks for code-scanning checks on
    recent merged PRs[^scorecard-checks], as the SAST row in
    [The Scorecard checks](#the-scorecard-checks) says.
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
  run, then measured: the Measured column is the result published for the run at
  `b611376`, at 2026-12-15T15:07:50Z, scoring 5.9, read
  2026-12-15[^scorecard-result].
  - The run at `6fc1323`, at 2026-12-13T06:01:07Z, scored 5.6, with
    Pinned-Dependencies and SAST at 0; every other check scored as in the
    Measured column.
  - The first run, at `dd75ba1` on 2026-12-11, scored 4.3, with
    Dependency-Update-Tool and Security-Policy at 0 too, before [#153] and
    [#145] merged; every other check scored as at `6fc1323`.
  - A -1 is an inconclusive check, which the aggregate leaves
    out[^scorecard-aggregate].
  - `not run` marks an experimental check, which runs only with
    `SCORECARD_EXPERIMENTAL` set, and which the published result
    omits[^scorecard-experimental].
- With what jj-kit does about each that fails:

| Check                  | Estimate     | Measured | Pick                                                                                |
| ---------------------- | ------------ | -------- | ----------------------------------------------------------------------------------- |
| Binary-Artifacts       | pass         | 10       | —                                                                                   |
| Branch-Protection      | about 3 to 4 | 3        | accept: the ruleset asks for no approvals, since a solo owner can't approve own PRs |
| CI-Tests               | pass         | 10       | —                                                                                   |
| CII-Best-Practices     | 0            | 0        | leave: a bestpractices.dev self-assessment is the owner's call                      |
| Code-Review            | 0            | 0        | accept: a solo maintainer                                                           |
| Contributors           | low          | 0        | accept                                                                              |
| Dangerous-Workflow     | pass         | 10       | —                                                                                   |
| Dependency-Update-Tool | 0 or pass    | 10       | fixed by `renovate.json5` ([#153]), which the check reads alone                     |
| Fuzzing                | 0            | 0        | accept: config packages, little to fuzz                                             |
| License                | pass         | 10       | —                                                                                   |
| Maintained             | 0            | 0        | leave: the repo is under 90 days old until 2027-02-23                               |
| Packaging              | unknown      | -1       | leave: publishing runs inside a composite action; "packaging workflow not detected" |
| Pinned-Dependencies    | low          | 1        | accept: never trade the lockfile design for a score                                 |
| SAST                   | 0 or pass    | 4        | CodeQL default setup, on since 2026-12-13; rises as checked PRs merge, as below     |
| SBOM                   | 0            | not run  | accept: npm provenance covers what consumers check                                  |
| Security-Policy        | 0            | 10       | fixed by `SECURITY.md` ([#145])                                                     |
| Signed-Releases        | inconclusive | -1       | leave: the provenance is on npm, and the GitHub releases carry no assets            |
| Token-Permissions      | high         | 10       | —                                                                                   |
| Vulnerabilities        | unknown      | 10       | —                                                                                   |
| Webhooks               | inconclusive | not run  | —                                                                                   |

- **Signed-Releases reads "no releases found"** though the GitHub releases
  exist: its probe skips a release with no assets[^scorecard-releases], and none
  of jj-kit's has any, as of 2026-12-13.

- **SAST rises slowly now that CodeQL default setup is on**: it reads the last
  30 commits on `main`, skips each that came from no merged PR, and of the rest
  counts those whose PR head carries a `success` or `neutral` check from the
  `github-advanced-security` or `github-code-scanning` app, scoring 10 times
  that share, rounded down[^scorecard-sast].
  - Default setup has no workflow file for its `sastToolConfigured` probe to
    find, so the share alone sets the score: with every commit from a merged PR,
    as on jj-kit's `main`, 3 checked commits of 30 score 1, and 10 needs all 30.
  - Default setup's `Analyze` check runs belong to the `github-actions` app,
    wherever they run, so they never count; only a check from one of the two
    apps does.
  - Default setup posts one on a PR's head: [#208]'s head `474bfd4` carries a
    `CodeQL` check from `github-advanced-security`, `success`, as of 2026-12-13.
  - The last result before default setup, at `66ae8dd` at 2026-12-13T20:34:44Z,
    reads "0 commits out of 30 are checked with a SAST tool"[^scorecard-result].
  - **As of 2026-12-15 it scores 4**: the result at `b611376` reads "SAST tool
    is not run on all commits -- score normalized to 4", from "12 commits out of
    30 are checked with a SAST tool"[^scorecard-result].
    - The 12 are every commit on `main` after `66ae8dd`, from [#208] on; the
      other 18 merged before default setup was on, so the score reaches 10 once
      18 more checked PRs merge.
  - **A version PR, opened by `github-actions[bot]`, carries the check too**, so
    it doesn't keep SAST short of 10: the heads of all four merged since default
    setup went on, [#174], [#211], [#214] and [#219], each carry a `CodeQL`
    check from `github-advanced-security`, `success`, as of 2026-12-15.
    - CodeQL's run, event `dynamic`, doesn't wait for the owner's approval as
      the PR's `pull_request` runs do: at [#228]'s head `90f7d9c` it succeeded
      while `☁️ CI` and `🔏 Owner approval` read `action_required`.

- **Pinned-Dependencies flags an exact-tag `uses:` even when the lockfile pins
  it** ([scorecard#5533]); support is in the open [scorecard#5247], and a tag on
  an immutable release counts as pinned[^scorecard-checks].
  - As of 2026-12-15 it scores 1, with 2 of 16 GitHub-owned and 0 of 1
    third-party action dependencies pinned at `b611376`, up from 0, with 1 of 15
    and 0 of 1, at `6fc1323`[^scorecard-result].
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

- The badge started at 4.3, read 5.6 as of 2026-12-13, once [#153] and [#145]
  landed, and 5.9 as of 2026-12-15; it rises again as Maintained clears and as
  SAST rises with merged PRs that CodeQL checks.
- A rejected publish fails the run on `main`, and fixing it takes a PR; the
  badge likely keeps the last published score meanwhile, since the API serves
  only results it accepted, which is unchecked.
- After Maintained clears on 2027-02-23, compare the published per-check scores
  with the table, and update this record where they differ ([#207]), as [#209]
  did on 2026-12-15 once CodeQL-checked PRs had merged.
- A job added to `scorecard.yml` must keep within the publish rules, or the
  badge stops updating.

## Links

- [#144], which adds Scorecard and CodeQL.
- [#145], which adds the security policy, `SECURITY.md`.
- [#153], which readies jj-kit for the central Renovate runner.
- [#156], which checks whether a ruleset edit fires `branch_protection_rule`.
- [#207], which records that CodeQL default setup is on.
- [#209], which re-measures the checks table once CodeQL-checked PRs have
  merged.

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

[^scorecard-aggregate]:
    `GetAggregateScore` weighs each check by its risk and skips a check scoring
    below 0; read on 2026-12-13 at `ossf/scorecard` commit `d7552fb`, the commit
    the published result names, v5.7.0.

[^scorecard-checks]:
    Each check's docs say what it looks for and how it scores; read 2026-12-10.

[^scorecard-experimental]:
    SBOM and Webhooks are the two definitions marked experimental, and
    `checks/all_checks.go` drops them unless `SCORECARD_EXPERIMENTAL` is set;
    read on 2026-12-13 at commit `d7552fb`.

[^scorecard-policy]:
    Read in `ossf/scorecard`'s `checks/raw/security_policy.go` and
    `checks/evaluation/security_policy.go` on 2026-12-11.

[^scorecard-releases]:
    The probe looks at the last 5 releases and skips one with no assets, and
    `checks/evaluation/signed_releases.go` then reads "no releases found"; read
    on 2026-12-13 at commit `d7552fb`.

[^scorecard-result]:
    Read on 2026-12-13 with `?commit=<full SHA>` for `dd75ba1` and `6fc1323`,
    and without it for the latest then, `66ae8dd`; read again on 2026-12-15 with
    it for `6fc1323`, `66ae8dd` and `b611376`. The score and each check's score,
    reason and details are the API's.

[^scorecard-sast]:
    `checks/raw/sast.go` reads the check runs on each merged PR's head and keeps
    the two apps and two conclusions above, and `checks/evaluation/sast.go`
    scores the share proportionally when no CodeQL workflow is found, through
    `checker/check_result.go`'s `CreateProportionalScore`, which divides as
    integers, so it rounds down; read on 2026-12-13 at commit `d7552fb`.

[^scorecard-verifier]:
    Read at `ossf/scorecard-infra` commit `0e16c86` on 2026-12-10, with
    `verify_diagnostics.go` beside it allowing `cache-mode: none`; read again on
    2026-12-13 at commit `6cbe75a`, with `post_results.go` beside it, whose
    `getAndVerifyWorkflowContent` fetches "the (possibly) reusable workflow" the
    signing certificate names, and whose test data holds inter-repo and
    intra-repo reusable-workflow results.

[#144]: https://github.com/jjloneman/jj-kit/issues/144
[#145]: https://github.com/jjloneman/jj-kit/issues/145
[#153]: https://github.com/jjloneman/jj-kit/issues/153
[#156]: https://github.com/jjloneman/jj-kit/issues/156
[#162]: https://github.com/jjloneman/jj-kit/issues/162
[#174]: https://github.com/jjloneman/jj-kit/pull/174
[#207]: https://github.com/jjloneman/jj-kit/issues/207
[#208]: https://github.com/jjloneman/jj-kit/pull/208
[#209]: https://github.com/jjloneman/jj-kit/issues/209
[#211]: https://github.com/jjloneman/jj-kit/pull/211
[#214]: https://github.com/jjloneman/jj-kit/pull/214
[#219]: https://github.com/jjloneman/jj-kit/pull/219
[#228]: https://github.com/jjloneman/jj-kit/pull/228
[Consuming the kit]: ../references/consuming.md#scorecard
[How the actions' own dependencies are pinned]: action-pins.md
[scorecard#5247]: https://github.com/ossf/scorecard/pull/5247
[scorecard#5533]: https://github.com/ossf/scorecard/issues/5533
[Which badges the READMEs show]: readme-badges.md
