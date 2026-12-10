---
type: Decision
title: Which badges each package README shows
description:
  Each published package's README opens with one row of shields.io badges,
  sorted by label ignoring case and a leading emoji, nearly all read live from
  npm or GitHub, with Simple Icons logos where one exists, and absolute links so
  the row works on npmjs.com.
tags:
  - badges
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
  - supply-chain
  - testing
  - typescript
sources:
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
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-10T17:40:15Z }
verified: { by: human:jjloneman, at: 2026-12-10T17:44:37Z }
---

# Which badges each package README shows

- npmjs.com shows each package's README as its page, so the README is the first
  thing a consumer reads.
- The six packages first went to npm on 2026-12-10 with no badges, and the owner
  asked for many shields.io badges with Simple Icons logos.

## Decision

- **As of 2026-12-10**, from the six `packages/*/README.md` and a probe of every
  badge URL that day.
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
- **Every logo is a Simple Icons slug with `logoColor=white`**, as the root
  README's badges are.
  - An icon missing from shields.io's pinned `simple-icons` draws the badge with
    no logo, rather than breaking it.
- **Every link is absolute**, since no `packages/*/LICENSE` exists for a
  relative link to reach, and absolute links work the same on GitHub and
  npmjs.com.
- **Every badge has alt text naming it**, such as `npm version`.
- **The regex badges percent-encode their patterns**, `(` and `)` included,
  since a raw `)` ends the Markdown link early.
- **Rejected: a provenance badge from shields.io itself**, since it has no
  provenance route.
- **Rejected: Libraries.io, npms.io and Socket score badges**, each of which
  returned "invalid", "package not found or too new" or "badge not found".
- **Rejected: badges on the actions and changes to the root README:** the
  actions aren't on npm and have no README, and the root README already has its
  own row.
- **Rejected: a shared generator and a test of the set:** the row changes
  rarely, and a wrong package name shows up as a broken badge.

## Why

- A row read live from npm and GitHub never drifts from a hand-typed number;
  only `coverage` and `GitHub` are static, and each states a fact no release
  changes.
- A badge that could mislead stays out, even though the owner asked for many.
- Sorting by label makes each row predictable, so the six read alike.

## Consequences

- A README change ships in each package's tarball, so a badge change releases
  every package it touches.
- A PR that adds or drops a required peer, or makes one optional, edits that
  package's badge row.
- A PR that lowers the coverage gate edits every `coverage` badge.
- Renaming `docs/decisions/index.md` or the root `package.json`'s
  `packageManager` field breaks the `📚 OKF` or `pnpm` badge.
- A version published without provenance turns `provenance` into `no result`.
- New peer packages get a badge from Simple Icons only when it has their icon;
  Simple Icons adds a brand only when it meets popularity and trademark
  rules[^simple-icons-contributing].

## Links

- [#124], which adds the badges.
- [#127], which brings a Sigstore icon to the `provenance` badge.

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
