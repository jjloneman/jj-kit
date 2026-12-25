---
type: Decision
title: "Why decisions and references are two OKF bundles"
description:
  "Why the kit works the way it does lives in `docs/decisions/` (`type:
  Decision`), and how it's built and consumed lives in `docs/references/`
  (`type: Reference`), as two Open Knowledge Format v0.3 bundles that agents
  draft, CI checks with okf-tools' `okf check --strict` and its house rules, and
  the owner signs off with okf-tools' `okf-verify` or on GitHub, through
  okf-tools' own reusable workflows."
tags:
  - agents
  - bundles
  - ci
  - frontmatter
  - github-app
  - okf
  - okf-tools
  - reusable-workflows
  - status
  - verification
sources:
  - id: okf-spec
    resource: https://github.com/open-knowledge-format/open-knowledge-format/blob/527e81aff55992be21507e97004286789126f88c/SPEC.md
    title: Open Knowledge Format specification, v0.3
  - id: okf-tools-check
    resource: https://github.com/jjloneman/okf-tools/blob/v0.9.0/README.md
    title: okf-tools 0.9.0 README
status: stable
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-24T19:36:52Z" }
verified:
  - { by: "human:jjloneman", at: "2026-12-11T20:23:02Z" }
  - { by: "human:jjloneman", at: "2026-12-15T21:07:26Z" }
  - { by: "human:jjloneman", at: "2026-12-15T21:40:56Z" }
  - { by: "human:jjloneman", at: "2026-12-16T16:16:00Z" }
  - { by: "human:jjloneman", at: "2026-12-17T06:06:44Z" }
  - { by: "human:jjloneman", at: "2026-12-19T23:17:24Z" }
  - { by: "human:jjloneman", at: "2026-12-19T23:42:21Z" }
  - { by: "human:jjloneman", at: "2026-12-20T00:48:19Z" }
  - { by: "human:jjloneman", at: "2026-12-25T04:25:22Z" }
---

# Why decisions and references are two OKF bundles

- The kit's design choices need writing down, so a later change, by a person or
  an agent, can check itself against them.

## Decision

- **As of 2026-12-19,** from `okf.config.json`.
- **okf-tools' settings live in `okf.config.json` at the repo root**, the
  owner's pick of 2026-12-19 ([#257]), not in `package.json`'s `okf` key, where
  they were until then: it takes comments, so each setting that needs a reason
  has it beside it, and its `$schema` has an editor complete and check the
  settings.
  - This record names each setting as okf-tools' README does, so `okf.bundles`
    is that file's `bundles`[^okf-tools-check].
  - Its `$schema` names okf-tools by major and minor version, so a bump to a new
    minor edits it by hand: `okf init` writes it only in a file it creates.
  - **Rejected: staying in `package.json`**, which takes no comments, and whose
    editor schema knows nothing of `okf`.
  - **Rejected: both files**, which okf-tools refuses.
  - It moved in a PR after the bump to 0.9.0, the first release that reads it,
    since the sign-off workflow runs the okf-tools `main` has.
- **Two Open Knowledge Format v0.3 bundles**[^okf-spec]:
  - `docs/decisions/`, one `type: Decision` record per choice, saying why;
  - `docs/references/`, `type: Reference` pages saying how the kit is built and
    how a repo consumes it.
- **Each bundle lists its records in its `index.md`**, sorted by title, with its
  frontmatter shape and tag vocabulary.
- **Records are signed off with okf-tools' `okf-verify`**, configured by
  `okf.bundles` and `okf.verifiedBy: human:jjloneman`, and run as
  `pnpm okf:verify`.
  - **A sign-off shows the username alone**, the owner's pick of 2026-12-19
    ([#257]): `okf.displayNames` maps `human:jjloneman` to `null`.
    - **Rejected: a display name**, since the one signer's username already says
      who signed, and the name makes each new sign-off three lines, not one.
    - **Rejected: leaving it unset**, since the first `pnpm okf:verify` run by
      hand then asks for a name and commits the answer to the
      settings[^okf-tools-check].
- **`okf check --strict` checks both bundles**, as `pnpm okf:check` in
  `pnpm check`, and in CI through okf-tools' reusable `okf-check.yml`, as of
  2026-12-19 on okf-tools 0.9.0.
  - It fails on a warning too, so every footnote needs a `sources` entry with
    its id, and a `generated.at` ahead of the clock fails.
  - A notice passes, such as `T007`, for a repo file a record's `sources` cites
    that changed since its sign-off: the record needs a new sign-off, not a new
    `generated`. No record cites one as of 2026-12-15.
  - The called workflow checks out the full history, since `okf check` diffs
    each record against `origin/main` to fail a signed-off one whose body or
    frontmatter changed, beyond formatting, whitespace, link repair and `tags`,
    with no new `generated.at`; a shallow checkout falls back to `HEAD` and sees
    no change.
  - **`changed: false` checks every record**, not only the branch's changes, so
    a push to `main` checks them all too.
    - **Rejected:** `changed: true`, as okf-tools has, under which a push to
      `main` checks nothing.
  - It runs the repo's own okf from the lockfile, so CI and `pnpm okf:verify`
    use one version.
    - **Rejected:** its `okf-version` input, which keeps the pnpm cache out of
      the job with write access, but lets CI's okf drift from the one that
      signs; only a PR from this repo reaches that job.
  - **Rejected:** a step in `🧹 Lint & format`, which needs no ruleset change
    but would fetch the full history for linting and read as a lint failure.
- **Records are checked, and can be signed off, on GitHub, by the workflows
  okf-tools runs on itself** ([#112]), the owner's pick of 2026-12-12, so a
  record can be verified before a merge with no terminal and no agent:
  - `okf-check-caller.yml` runs the check, keeps one sign-off comment on a PR
    that lists its drafts, and posts the `⏳ OKF drafts` status, which fails
    while one waits;
  - `okf-sign-off-caller.yml` signs drafts off as the owner when they tick the
    comment's box, comment `/okf verify` or start it from the Actions tab, and
    leaves them as drafts on `/okf leave-draft`;
  - `okf-dashboard-caller.yml` keeps one issue, "📝 OKF records to verify", as
    below.
  - **`okf.signers` maps the owner's GitHub login to `human:jjloneman`**, so a
    sign-off asked for by anyone else is refused; it's read from `main`, never
    from the PR.
  - **The sign-off commit comes from a GitHub App**, whose ID and key are
    secrets of the `okf-sign-off` environment, which only `main` may deploy to,
    so no other branch's run reads them, and whose push starts CI.
  - **The ruleset requires `📚 OKF records / 🩺 OKF check` and
    `⏳ OKF drafts`**, so a draft merges only once it's verified or left as one
    on purpose.
    - The job that writes the comment isn't required, since it's skipped on a
      push, and the status already carries its result.
    - **Rejected: `okf.drafts: "block"`**, which takes away `/okf leave-draft`,
      the one way to merge a draft on purpose.
  - **A fork's PR can't merge as it is**: its token can't post `⏳ OKF drafts`,
    so the owner moves it to a branch here first, as okf-tools' README
    says[^okf-tools-check].
  - **Rejected: `📚 OKF records` as a job of `ci.yml`**, as it was until [#112],
    which checks the records but leaves a terminal the only way to sign one off.
  - **Rejected: the comment alone**, with no sign-off workflow or with
    `⏳ OKF drafts` not required, which shows the drafts but can't act on them,
    or lets one merge unseen.
- **The three callers are written by `okf init`**, never by hand, and
  `pnpm okf:callers`, which is `okf init --check`, fails in `pnpm check` and
  `🧹 Lint & format` when one isn't what the installed okf-tools writes.
  - jj-kit's own triggers and `with:` inputs are kept by `okf init`; the rest,
    the SHA pin and the permissions included, is okf-tools'.
  - Run on 2026-12-16 in a depth-1 clone, as that job checks out: it passes when
    the callers are current, and fails on an older pin or a weakened permission.
  - **`okf.skip` leaves out `okf init`'s other parts**: `agent-block`, since its
    1.2 KB doesn't fit `AGENTS.md`'s budget, `skills` and `merge-driver`.
  - **Rejected: hand-written callers**, which drift at each okf-tools release
    with nothing to catch it.
  - **Rejected: `okf:callers` as a job of its own**, one more required check for
    a step that needs no history.
- **One issue lists each record on `main` that needs verifying, with a box that
  verifies it**, the owner's pick of 2026-12-16 ([#112]): a record merged as a
  draft, or a signed-off one whose cited file a later merge changed.
  - It opens when there's one to list and closes when there's none.
  - A ticked record waits on one PR, from `okf-sign-off/dashboard`, which the
    owner merges; the App rebuilds that branch whole on each run, so
    `🦋 Changeset` skips it through `require-changeset`'s `skip-branches`.
  - It uses the sign-off workflow's App and environment, so the App's key is
    used on every push to `main`, to rebuild that PR, not only when the owner
    asks.
  - As of 2026-12-16 okf-tools had tested the boxes against a fake GitHub alone;
    `checkbox: false` turns them off and keeps the list.
  - **Rejected: no dashboard, or a list with no boxes**, since a record that
    reaches `main` unverified would need a terminal again.
  - **Rejected: skipping that branch in the `🦋 Changeset` job's `if:`**, since
    `skip-branches` is the kit's own input for it.
- **`okf.rules` extends okf-tools' `recommended-tags` preset**, the owner's pick
  of 2026-12-19 ([#257]), which turns on 14 house rules at
  `error`[^okf-tools-check]: the 11 of `recommended`, which it extended from
  [#254] until then, and three for tags:
  - `tags-required`, `tags-kebab-case` and `tags-count`, for 5 to 10 kebab-case
    tags on each record, as [How a record's tags are laid out](tags-layout.md)
    says;
  - `tags-sorted` and `tags-layout` with `layout: block`, for a sorted block
    list of tags;
  - `index-entry-missing`, `index-entry-stale` and `index-entry-order`, for an
    `index.md` that lists every record, by its current title and description,
    sorted by title;
  - five layout rules `okf check --fix` fixes by itself, the owner's pick of
    2026-12-15 on [#245], so every record is laid out one way; its fix
    reformatted all 34 and kept every sign-off:
    - `text-quoted` and `trust-quoted`, for quotes around `title`, `description`
      and each `by` and `at`, since YAML can read a bare value as a number, a
      boolean or nothing;
    - `key-order`, with jj-kit's own `order`, as below;
    - `sources-sorted`, for `sources` sorted by `id`;
    - `link-definitions-sorted`, for the link definitions ending a record sorted
      by label;
  - `unsigned-not-draft`, for a record that needs a sign-off and isn't a draft,
    as below.
  - **Rejected: staying on `recommended`**, which leaves the number of tags to
    review: 19 of the 34 records were outside 5 to 10.
  - **Rejected: naming each rule instead**, as `okf.rules` did until [#254], so
    that a rule a later okf-tools adds to the preset is a choice to make, not a
    failed check on its bump. A bump already gets a PR of its own, where a new
    rule gets read, while a list by hand misses it without a word.
  - **A bump's own PR never names a rule the new version adds**: the sign-off
    workflow runs the okf-tools `main` has on a PR's records, and it refuses a
    config that names a rule it doesn't know, as 0.7.1 did with
    `unsigned-not-draft` on 2026-12-17.
- **It adds one rule and sets its own `key-order`**, both at `error`:
  - `issue-links`, which fails a record that cites an issue as a bare `#N`, and
    needs jj-kit's issues URL;
  - `key-order`, with its `order` as `type`, `title`, `description`, `tags`,
    `sources`, `status`, `superseded_by`, `generated`, `verified`, the layout
    each record already had.
    - `superseded_by` sits where `okf deprecate` writes it, after `status`.
    - **Rejected:** leaving `sources` out of `order`, which moves it below
      `verified` in 25 records, since the rule puts the keys `order` doesn't
      list last.
    - **Rejected:** the preset's `order`, which stops at `tags`, so nothing
      would hold the keys after it in place.
- **The other house rules stay off**, as of 2026-12-19:
  - `source-uncited`, which nothing here asks for and `okf check --fix` can't
    fix: it reports 4 of the 34 records[^okf-tools-check], each an edit by hand;
  - `tags-vocabulary`: the vocabulary lives in each `index.md`, and a second
    copy in `okf.config.json` would drift;
  - `wikilink`: nothing here asks for it.
- **Markdown outside the bundles gets no check:** `issue-links` reads only
  records, and as of 2026-12-10 no README or other Markdown cites a bare issue
  number outside code, so AGENTS.md's rule and review guard it.
- **Both bundles follow OKF v0.3**, the version okf-tools 0.7.0 follows, as of
  2026-12-15: each `index.md` declares it as `okf_version`, with a `title` and a
  `description` saying what the bundle covers and when to read it.
  - The description is written by hand, and no `okf` check fails when it's
    missing.
  - The spec's links name the commit okf-tools pins, since the spec's `main` can
    move to a later version.
- **An agent drafts a record as `status: draft`** and records itself in
  `generated`; it never adds a `verified` entry on its own.
- **A record is updated in the same PR as the behavior it describes**,
  re-stamping `generated` and going back to `status: draft`, through
  `okf touch --draft`, until the owner verifies it again: the owner's pick of
  2026-12-16 ([#112]).
  - [Maintaining jj-kit](../references/maintaining.md#records) lists the edits
    that keep the stamp and the status.
  - **Rejected: re-stamping alone, with the status kept**, the rule from [#243]
    until then: the sign-off comment and `⏳ OKF drafts` read drafts alone, so
    an edited record would merge unseen and couldn't be verified on GitHub, as
    run on 2026-12-16 on 0.7.1.
  - **`okf check`'s `unsigned-not-draft` rule fails a record that needs a
    sign-off and isn't a draft**, since [#254].
    - It catches a new record written as `stable` too.
    - A `deprecated` record passes, since a draft would lose its retirement, and
      so does one whose cited file alone changed.
    - An edit with no re-stamp is `T006`'s to fail, since this rule reads only
      the stamps.
    - **Rejected: jj-kit's own script over `okf status --format json`**, which
      did this from [#112] until then, when no okf rule did: both gave the same
      verdict on 17 fabricated records, as run on 2026-12-17 on 0.8.0.

## Why

- A decision record holds the reasons and rejected options that code and commits
  don't.
- No thread records why two bundles rather than one; the drafter's reading, for
  the owner to confirm at sign-off:
  - references change with every package, while decisions change only when a
    choice is revisited;
  - so keeping them apart keeps a decision's sign-off from going stale with each
    package PR.
- okf-tools is the owner's own tool for this, already used in okf-tools itself.
- A check in CI keeps a rule from depending on review alone: before [#63], a
  bare `#N` and an unsorted tag list were caught only by AGENTS.md and review.

## Consequences

- Each package or action PR, [#4] to [#11], updates `architecture.md` and
  `consuming.md` in the same PR as its change.
- **A PR that edits a signed-off record waits for the owner**, to verify it or
  leave it as a draft, before it can merge.
- **A bump of okf-tools runs `okf init` in the same PR**, or `pnpm okf:callers`
  fails it: Renovate gives it a PR of its own and runs `okf init` there itself,
  and a bump by hand runs `pnpm exec okf init` ([#252]; see
  [How jj-kit's own Renovate config is shaped](renovate-config.md)).
  - A rule the new version adds to `recommended-tags` can fail `pnpm okf:check`
    there too: fix the records, or set the rule to `off` beside `extends`, with
    why.
- **A sign-off from GitHub is a commit on the PR's branch**, so whoever works on
  it fetches before pushing; one that's lost fails `⏳ OKF drafts` again rather
  than passing.
- **If the App or its secrets fail**, `pnpm okf:verify` and a push still sign a
  record off.
- `docs/` is outside every package's `files`, so the bundles never ship to npm.

## Links

- [#12], which added okf-tools and the `okf` config.
- [#3], which records this decision.
- [#54], which turned on the `issue-links` rule.
- [#63], which bumped okf-tools to 0.3.0 and runs `okf check` in CI.
- [#177], which bumped okf-tools to 0.5.0.
- [#243], which bumped okf-tools to 0.7.0.
- [#245], which moved the bundles to OKF v0.3 and turned on the five layout
  rules.
- [#112], which bumped okf-tools to 0.7.1 and adopted its check, sign-off and
  dashboard workflows.
- [#254], which bumped okf-tools to 0.8.0 and extended its `recommended` preset.
- [#257], which bumped okf-tools to 0.9.0, extended its `recommended-tags`
  preset and moved the settings to `okf.config.json`.
- [#252], which has Renovate run `okf init` when it bumps okf-tools.

[^okf-spec]:
    OKF v0.3 defines a bundle as a folder of Markdown records with YAML
    frontmatter, listed in an `index.md`, whose own frontmatter may hold the
    bundle's `okf_version`, `title` and `description`.

[^okf-tools-check]:
    The README's "Rules" and "House rules" tables list each code, its severity
    and what turns it on, and its reusable workflow sections say what each
    caller needs and what a fork's pull request can't do. Its "Interactive"
    section says when `okf verify` asks for a display name. Run on 2026-12-19:
    okf-tools 0.9.0's `okf check` over both bundles, with each of the rules left
    off turned on in turn, gave the counts above.

[#3]: https://github.com/jjloneman/jj-kit/issues/3
[#4]: https://github.com/jjloneman/jj-kit/issues/4
[#11]: https://github.com/jjloneman/jj-kit/issues/11
[#12]: https://github.com/jjloneman/jj-kit/issues/12
[#54]: https://github.com/jjloneman/jj-kit/issues/54
[#63]: https://github.com/jjloneman/jj-kit/issues/63
[#112]: https://github.com/jjloneman/jj-kit/issues/112
[#177]: https://github.com/jjloneman/jj-kit/issues/177
[#243]: https://github.com/jjloneman/jj-kit/issues/243
[#245]: https://github.com/jjloneman/jj-kit/issues/245
[#252]: https://github.com/jjloneman/jj-kit/issues/252
[#254]: https://github.com/jjloneman/jj-kit/issues/254
[#257]: https://github.com/jjloneman/jj-kit/issues/257
