---
type: Decision
title: Why decisions and references are two OKF bundles
description:
  "Why the kit works the way it does lives in `docs/decisions/` (`type:
  Decision`), and how it's built and consumed lives in `docs/references/`
  (`type: Reference`), as two Open Knowledge Format v0.2 bundles that agents
  draft, CI checks with okf-tools' `okf check --strict` and its house rules, and
  the owner signs off with okf-tools' `okf-verify`."
tags:
  - agents
  - bundles
  - ci
  - decisions
  - markdown
  - okf
  - okf-tools
  - references
  - rulesets
  - status
  - tags
  - verification
sources:
  - id: okf-spec
    resource: https://github.com/GoogleCloudPlatform/knowledge-catalog/blob/main/okf/SPEC.md
    title: Open Knowledge Format specification
  - id: okf-tools-check
    resource: https://github.com/jjloneman/okf-tools/blob/v0.7.0/README.md
    title: okf-tools 0.7.0 README
status: stable
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-15T20:59:08Z" }
verified:
  - { by: human:jjloneman, at: 2026-12-11T20:23:02Z }
  - { by: "human:jjloneman", at: "2026-12-15T21:07:26Z" }
---

# Why decisions and references are two OKF bundles

- The kit's design choices need writing down, so a later change, by a person or
  an agent, can check itself against them.

## Decision

- **As of 2026-11-25,** from `package.json`'s `okf` block.
- **Two Open Knowledge Format v0.2 bundles**[^okf-spec]:
  - `docs/decisions/`, one `type: Decision` record per choice, saying why;
  - `docs/references/`, `type: Reference` pages saying how the kit is built and
    how a repo consumes it.
- **Each bundle lists its records in its `index.md`**, sorted by title, with its
  frontmatter shape and tag vocabulary.
- **Records are signed off with okf-tools' `okf-verify`**, configured by
  `okf.bundles` and `okf.verifiedBy: human:jjloneman`, and run as
  `pnpm okf:verify`.
- **`okf check --strict` checks both bundles**, as `pnpm okf:check`, in CI's
  `📚 OKF records` job, a required check, and in `pnpm check`, as of 2026-12-15
  on okf-tools 0.7.0.
  - It fails on a warning too, so every footnote needs a `sources` entry with
    its id, and a `generated.at` ahead of the clock fails.
  - A notice passes, such as `T007`, for a repo file a record's `sources` cites
    that changed since its sign-off: the record needs a new sign-off, not a new
    `generated`. No record cites one as of 2026-12-15.
  - The job checks out the full history, since `okf check` diffs each record
    against `origin/main` to fail a signed-off body changed, beyond formatting,
    whitespace and link repair, with no new `generated.at`; a shallow checkout
    falls back to `HEAD` and sees no change.
  - It checks every record, not only the branch's changes, so a push to `main`
    checks them all too.
  - It runs as a job of its own, so only it pays for the full history, and a
    records failure is named as one.
  - **Rejected:** a step in `🧹 Lint & format`, which needs no ruleset change
    but would fetch the full history for linting and read as a lint failure.
  - **Rejected:** okf-tools' reusable `okf-check.yml`, which as of 2026-12-10
    turned each draft into a review thread the ruleset makes block a merge; that
    flow is a choice of its own.
    - On 0.7.0, with `review-comments: true`, it instead keeps one sign-off
      comment on the PR and posts a `⏳ OKF drafts` status, which a ruleset can
      require; [#112] decides whether to adopt it.
- **`okf.rules` turns on, at `error`, the house rules that enforce what this
  record and AGENTS.md already ask**:
  - `issue-links`, which fails a record that cites an issue as a bare `#N`;
  - `tags-required`, `tags-sorted` and `tags-layout` with `layout: block`, for a
    sorted block list of tags;
  - `index-entry-missing`, `index-entry-stale` and `index-entry-order`, for an
    `index.md` that lists every record, by its current title and description,
    sorted by title.
- **The other house rules stay off**, as of 2026-12-15:
  - seven that nothing here asks for, each of which would edit signed-off
    records, this many of the 34[^okf-tools-check]:
    - `text-quoted` and `trust-quoted`, all 34 each;
    - `key-order`, 25, with its `order` as `type`, `title`, `description`,
      `tags`, `status`, `generated`, `verified`;
    - `tags-count`, 19;
    - `sources-sorted`, 5;
    - `source-uncited`, 4;
    - `link-definitions-sorted`, 2;
    - `okf check --fix` can't fix `tags-count` or `source-uncited`; it fixes the
      other five and keeps each sign-off;
  - the `recommended` preset, which turns on the five it can fix, with
    `tags-sorted`, `tags-layout` and the index rules above: its fix would edit
    all 34 records;
  - `tags-vocabulary`: the vocabulary lives in each `index.md`, and a second
    copy in `package.json` would drift;
  - `tags-kebab-case` and `wikilink`: nothing here asks for them.
- **Markdown outside the bundles gets no check:** `issue-links` reads only
  records, and as of 2026-12-10 no README or other Markdown cites a bare issue
  number outside code, so AGENTS.md's rule and review guard it.
- **The bundles stay OKF v0.2:** okf-tools 0.7.0 follows v0.3 but checks them
  with no errors, and `okf migrate --check` lists the move, as of 2026-12-15,
  which needs each `index.md` to gain a `description`, as a change of its own.
- **An agent drafts a record as `status: draft`** and records itself in
  `generated`; it never adds a `verified` entry on its own.
- **A record is updated in the same PR as the behavior it describes**,
  re-stamping `generated`, so a signed-off record shows as changed until the
  owner verifies it again.
  - [Maintaining jj-kit](../references/maintaining.md#records) lists the edits
    that keep the stamp.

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
- `docs/` is outside every package's `files`, so the bundles never ship to npm.

## Links

- [#12], which added okf-tools and the `okf` config.
- [#3], which records this decision.
- [#54], which turned on the `issue-links` rule.
- [#63], which bumped okf-tools to 0.3.0 and runs `okf check` in CI.
- [#177], which bumped okf-tools to 0.5.0.
- [#243], which bumped okf-tools to 0.7.0.
- [#112], which decides whether to adopt okf-tools' `okf-check.yml`.

[^okf-spec]:
    OKF v0.2 defines a bundle as a folder of Markdown records with YAML
    frontmatter, listed in an `index.md`.

[^okf-tools-check]:
    The README's "Rules" and "House rules" tables list each code, its severity
    and what turns it on. Run on 2026-12-15: okf-tools 0.7.0's
    `okf check --strict` over both bundles, with each house rule turned on
    alone, gave the counts above.

[#3]: https://github.com/jjloneman/jj-kit/issues/3
[#4]: https://github.com/jjloneman/jj-kit/issues/4
[#11]: https://github.com/jjloneman/jj-kit/issues/11
[#12]: https://github.com/jjloneman/jj-kit/issues/12
[#54]: https://github.com/jjloneman/jj-kit/issues/54
[#63]: https://github.com/jjloneman/jj-kit/issues/63
[#112]: https://github.com/jjloneman/jj-kit/issues/112
[#177]: https://github.com/jjloneman/jj-kit/issues/177
[#243]: https://github.com/jjloneman/jj-kit/issues/243
