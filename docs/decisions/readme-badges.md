---
type: Decision
title: Which badges the READMEs show
description:
  Each published package's README opens with one row of shields.io badges,
  sorted by label ignoring case and a leading emoji, nearly all read live from
  npm or GitHub, with Simple Icons logos where one exists, and absolute links so
  the row works on npmjs.com; the root README reads its pnpm and TypeScript
  versions live, links each package and action heading to its folder, and shows
  each package's npm version under its heading.
tags:
  - actions
  - badges
  - catalog
  - ci
  - engines
  - jj-kit-changesets-changelog
  - jj-kit-eslint-config
  - jj-kit-eslint-plugin
  - jj-kit-git-hooks
  - jj-kit-prettier-config
  - jj-kit-tsconfig
  - markdown
  - node
  - npm
  - okf
  - packages
  - peer-dependencies
  - pnpm
  - regex
  - releases
  - scorecard
  - supply-chain
  - testing
  - typescript
sources:
  - id: github-section-links
    resource: https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax#section-links
    title: GitHub Docs, section links
  - id: npm-provenance
    resource: https://docs.npmjs.com/generating-provenance-statements
    title: npm Docs, generating provenance statements
  - id: npm-types-badge
    resource: https://shields.io/badges/npm-types
    title: shields.io, npm types badge
  - id: shields-dynamic-regex
    resource: https://shields.io/badges/dynamic-regex-badge
    title: shields.io, dynamic regex badge
  - id: simple-icons-contributing
    resource: https://github.com/simple-icons/simple-icons/blob/develop/CONTRIBUTING.md
    title: Simple Icons, contributing guide
status: stable
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-10T23:38:59Z }
verified: { by: human:jjloneman, at: 2026-12-10T22:41:13Z }
---

# Which badges the READMEs show

- npmjs.com shows each package's README as its page, so the README is the first
  thing a consumer reads.
- The six packages first went to npm on 2026-12-10 with no badges, and the owner
  asked for many shields.io badges with Simple Icons logos.
- Reviewing the result, the owner asked for the root README's `pnpm` badge to
  show a full version, its license badge to draw an icon, each package heading
  to link to its folder, and a badge of each package's published version.

## Decision

- **As of 2026-12-10**, from the six `packages/*/README.md`, the root
  `README.md` and a probe of every badge URL that day.

### Package READMEs

- **One badge row right under each README's `#` title**, before its intro
  bullets, one badge per line in plain Markdown, as the root README places its
  own row.
  - Every badge line runs past 80 columns, so Prettier's `proseWrap: "always"`
    leaves the row as it is; a badge line short enough would join its neighbor.
- **The badges, sorted by label, ignoring case and a leading emoji:**
  - `CI`: `ci.yml`'s status on `main`, linking to its runs there.
  - `coverage`: a static `100%`, linking to the same runs; true while
    `vitest.config.ts` sets `thresholds: { 100: true }`, since `CI` fails below
    it.
    - **Rejected: Codecov or Coveralls**, which read "unknown" and "repository
      not found", since nothing uploads a coverage report.
  - `downloads`: npm downloads a month; it reads "package not found or too new"
    until npm's counts start.
    - **Rejected: total downloads (`npm/dt`)**, which shields.io redirects to an
      18-month count, saying less about current use than a month's.
  - `GitHub`: a static `jjloneman/jj-kit`, linking to the package's folder, so a
    reader on npmjs.com reaches the source in one click.
    - **Rejected: stars, open issues, last commit and repo size**, which
      describe the whole repo, not the package.
  - `last updated`: the time since the latest publish, the owner's pick; a
    stable package not republished for months may read as abandoned.
  - `license`: the published license, linking to the repo's `LICENSE`.
  - `node`: the `engines.node` range.
  - `npm`: the latest version, linking to the npm page.
    - **Rejected: a GitHub release badge** filtered to the package's tags, which
      shows the whole `<name>@<version>` tag and repeats `npm`.
  - `📚 OKF`: the decisions bundle's OKF version, read from `main`'s
    `docs/decisions/index.md` through shields.io's dynamic regex
    badge[^shields-dynamic-regex], linking to the record behind the package's
    design.
    - The 📚 emoji in its label stands in for a logo, since Simple Icons has no
      OKF icon and shields.io's `logo=` takes no emoji; the emoji is drawn as
      text, so it looks different on each system.
    - **Rejected: the Google Cloud logo**, which reads as a Google Cloud
      product, and **the Markdown logo**, which reads as a Markdown badge.
    - **Rejected: an okf-tools version badge**, since okf-tools is jj-kit's own
      dev tool, and the spec version is what a reader needs.
  - `peer <Tool>`: one badge for each peer not marked `optional` in
    `peerDependenciesMeta`, sorted by label like the rest, so by tool name,
    showing its range and linking to the tool's site.
    - `jj-kit-changesets-changelog`'s `peer Changesets` has no logo, since
      Simple Icons has no Changesets icon.
  - `pnpm`, on `jj-kit-git-hooks` only, whose commands run `pnpm`: the version
    in the root `package.json`'s `packageManager` on `main`, the pnpm jj-kit
    builds and tests with, not a minimum.
    - **Rejected: a static `pnpm: required`**, which the owner found less useful
      than a version, and **`github/package-json/packageManager`**, which shows
      the `pnpm@` prefix too.
  - `provenance`: `signed` while the latest version on npm lists a SLSA
    provenance attestation, read from the registry through the regex badge,
    linking to the npm page, whose Provenance box shows the
    build[^npm-provenance].
    - It takes the `npm` logo until Simple Icons has a Sigstore icon ([#127]).
  - `types`, on every package but `jj-kit-tsconfig`: `bundled` while the latest
    version's npm metadata has a `types` entry naming a `.d.ts`, `.d.mts` or
    `.d.cts` file, top-level or in `exports`, read through the regex badge;
    either form means the package ships its own types.
    - **Rejected: shields.io's `npm/types` badge**, which reads `TypeScript`,
      unclear on a badge, and reads it even for the JSON-only
      `jj-kit-tsconfig`[^npm-types-badge].
  - `unpacked size`: the published tarball's unpacked size.
    - **Rejected: gzipped bundle size** (bundlephobia, bundlejs), which was
      rate-limited or timed out, and measures a browser bundle these Node-only
      tools never become; **packagephobia**'s install size returned "badge not
      found".
- **Every link is absolute**, since no `packages/*/LICENSE` exists for a
  relative link to reach, and absolute links work the same on GitHub and
  npmjs.com.
- **Rejected: a provenance badge from shields.io itself**, since it has no
  provenance route.
- **Rejected: Libraries.io, npms.io and Socket score badges**, each of which
  returned "invalid", "package not found or too new" or "badge not found".
- **Rejected: badges on the actions:** they aren't on npm and have no README.
- **Rejected: a shared generator and a test of the set:** the row changes
  rarely, and a wrong package name shows up as a broken badge.
- **Rejected: linking each package README's `#` title to its folder:** on GitHub
  the title would link to the folder the reader is in, on npmjs.com the `GitHub`
  badge already links there, and the edit would release all six.

### The root README

- **It keeps its own row, in its own order**, not sorted by label: `CI`,
  `license`, `OpenSSF Scorecard`, `node`, `pnpm`, `TypeScript`, `lint`, `tests`.
  - The repo-level badges stay together, before the toolchain ones.
  - The root package is `private` and never on npm, so its README shows only on
    GitHub, and its links stay relative where they reach the repo.
- `license`: `github/license`, since npm has no root package to read, with the
  Open Source Initiative logo and shields.io's own green for a permissive
  license, as every package's `license` badge shows.
  - **Rejected: keeping `color=blue`**, which made it the one blue license badge
    in the kit.
- `OpenSSF Scorecard`: the score `scorecard.yml` publishes, read through
  shields.io's `ossf-scorecard` route with its label set, since the route's
  default label is `score`, linking to the result in Scorecard's viewer.
  - It has no logo, since Simple Icons has no OpenSSF icon.
  - **Rejected: `api.scorecard.dev`'s own badge**, which shows the same score in
    a look unlike the rest of the row (see
    [How jj-kit scans its own security](security-scanning.md)).
- `pnpm`: the version in the root `package.json`'s `packageManager` on `main`,
  read through the regex badge, capturing only `MAJOR.MINOR.PATCH`, so a
  corepack `+sha512` suffix would never show.
  - **Rejected: a static `pnpm 12`**, a major alone and not a version, and a
    static full version, which goes stale on every Renovate bump.
- `TypeScript`: the `typescript` entry of the `catalog` in `main`'s
  `pnpm-workspace.yaml`, read through the regex badge, anchored on the entry's
  two-space indent, so `typescript-eslint` never matches.
  - **Rejected: a static `TypeScript 6.0`**, a minor line, not a version.
- **Each package and action `###` heading links to its folder**, as
  `### [jj-kit-git-hooks](packages/git-hooks)`.
  - GitHub builds a heading's anchor from its text, dropping
    markup[^github-section-links], so the table of contents and each action's
    `homepage` fragment still resolve.
  - **Rejected: absolute `tree/main` links**, which point at `main` from any
    branch or fork, unlike the README's other in-repo links.
- **Each package heading has its `npm` version badge on the line below it**, the
  same badge its own README shows, with alt text naming the package, such as
  `jj-kit-git-hooks on npm`, since six would otherwise share one.
  - **Rejected: six badges in the top row**, which would mix repo facts with
    package versions, each needing its package in its label; **a badge inside
    the heading**, which puts an image in the heading's anchor text; and **a
    table of versions**, which repeats the six headings.
  - **Rejected: version badges for the actions**, which aren't on npm; a GitHub
    tag badge shows the whole `<name>@<version>` tag.

### Every README

- **Every logo is a Simple Icons slug with `logoColor=white`**; a badge whose
  tool Simple Icons lacks has none, such as `OpenSSF Scorecard`.
  - An icon missing from shields.io's pinned `simple-icons` draws the badge with
    no logo, rather than breaking it.
- **Every badge has alt text naming it**, such as `npm version`.
- **The regex badges percent-encode their patterns**, `(` and `)` included,
  since a raw `)` ends the Markdown link early.

## Why

- A row read live from npm and GitHub never drifts from a hand-typed number; in
  the package rows only `coverage` and `GitHub` are static, each stating a fact
  no release changes.
- The root row's `node`, `lint` and `tests` stay static: `node` is the
  `engines.node` major the kit requires, and `lint` and `tests` name tools, not
  versions, so each changes only with a deliberate edit to the kit's setup.
- A badge that could mislead stays out, even though the owner asked for many.
- Sorting by label makes each row predictable, so the six read alike.
- A version badge shows a full `MAJOR.MINOR.PATCH`, never a major or a minor
  line alone, so it states the exact version jj-kit runs.
- Linked headings and a version badge per package let a reader of the root
  README reach a package's source and its npm page in one click each.

## Consequences

- A package README change ships in that package's tarball, so a badge change
  there releases every package it touches; the root README ships in none.
- A new or renamed package or action folder needs its root README heading
  linked, and a new package its `npm` version badge there too.
- A PR that adds or drops a required peer, or makes one optional, edits that
  package's badge row.
- A PR that lowers the coverage gate edits every `coverage` badge.
- Renaming `docs/decisions/index.md` or the root `package.json`'s
  `packageManager` field breaks the `📚 OKF` or both `pnpm` badges; moving the
  `typescript` catalog entry, writing it as a range, or adding a comment after
  it breaks the root's `TypeScript` badge.
- The two `pnpm` badges capture differently: `jj-kit-git-hooks`' would show a
  corepack `+sha512` suffix, the root's would not; aligning them releases
  `jj-kit-git-hooks`.
- Renaming a package or action heading changes its anchor, which the table of
  contents and each action's `homepage` point at.
- A version published without provenance turns `provenance` into `no result`.
- New peer packages get a badge from Simple Icons only when it has their icon;
  Simple Icons adds a brand only when it meets popularity and trademark
  rules[^simple-icons-contributing].

## Links

- [#124], which adds the badges.
- [#127], which brings a Sigstore icon to the `provenance` badge.
- [#144], which adds the `OpenSSF Scorecard` badge.
- [#149], which fixes the root README's badges and links its headings.

[^github-section-links]:
    GitHub lowercases a heading's text, drops punctuation other than hyphens,
    turns spaces into hyphens, and removes markup, leaving only its contents.

[^npm-provenance]:
    npm shows a version's provenance, the build that made it and its
    transparency log entry, on the package page.

[^npm-types-badge]:
    Checked on 2026-12-10, shields.io's npm types badge read `TypeScript` for
    `jj-kit-tsconfig`, which has no `types` field but a `typescript` dev
    dependency.

[^shields-dynamic-regex]:
    shields.io's dynamic regex badge fetches a URL, matches a regular expression
    against its body, and shows the match after an optional replacement.

[^simple-icons-contributing]:
    Simple Icons' contributing guide asks for a brand at least a year old that
    meets a popularity metric, such as 100k weekly npm downloads, and whose
    terms allow its logo to be redistributed.

[#124]: https://github.com/jjloneman/jj-kit/issues/124
[#127]: https://github.com/jjloneman/jj-kit/issues/127
[#144]: https://github.com/jjloneman/jj-kit/issues/144
[#149]: https://github.com/jjloneman/jj-kit/issues/149
