---
type: Decision
title: "Which badges the READMEs show"
description:
  "Each published package's README opens with one row of shields.io badges,
  sorted by label ignoring case and a leading emoji, nearly all read live from
  npm or GitHub, with Simple Icons logos where one exists, and absolute links so
  the row works on npmjs.com; the root README reads its pnpm and TypeScript
  versions live, links each package and action heading to its folder, and shows
  each package's npm version under its heading; `jj-kit-readme-badges` writes
  every row from one table of badge definitions and each `package.json`, and its
  `--check` fails CI when a row drifts."
tags:
  - badges
  - ci
  - consumers
  - dogfooding
  - drift
  - jj-kit-readme-badges
  - markdown
  - npm
  - package-json
  - scorecard
sources:
  - id: github-section-links
    resource: https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax#section-links
    title: GitHub Docs, section links
  - id: npm-provenance
    resource: https://docs.npmjs.com/generating-provenance-statements
    title: npm Docs, generating provenance statements
  - id: npm-readme
    resource: https://docs.npmjs.com/about-package-readme-files
    title: npm Docs, about package README files
  - id: npm-types-badge
    resource: https://shields.io/badges/npm-types
    title: shields.io, npm types badge
  - id: shields-dynamic-json
    resource: https://shields.io/badges/dynamic-json-badge
    title: shields.io, dynamic JSON badge
  - id: shields-dynamic-regex
    resource: https://shields.io/badges/dynamic-regex-badge
    title: shields.io, dynamic regex badge
  - id: simple-icons-contributing
    resource: https://github.com/simple-icons/simple-icons/blob/develop/CONTRIBUTING.md
    title: Simple Icons, contributing guide
status: stable
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-25T11:42:49Z" }
verified:
  - { by: "human:jjloneman", at: "2026-12-15T20:01:01Z" }
  - { by: "human:jjloneman", at: "2026-12-16T00:23:02Z" }
  - { by: "human:jjloneman", at: "2026-12-16T01:11:17Z" }
  - { by: "human:jjloneman", at: "2026-12-20T00:48:19Z" }
  - { by: "human:jjloneman", at: "2026-12-25T10:57:33Z" }
  - { by: "human:jjloneman", at: "2026-12-27T08:42:16Z" }
---

# Which badges the READMEs show

- npmjs.com shows each package's README as its page, so the README is the first
  thing a consumer reads.
- The six packages first went to npm on 2026-12-10 with no badges, and the owner
  asked for many shields.io badges with Simple Icons logos.
- Reviewing the result, the owner asked for the root README's `pnpm` badge to
  show a full version, its license badge to draw an icon, each package heading
  to link to its folder, and a badge of each package's published version.
- The owner then wanted every one of their repos to show the same set, which
  hand-copied rows of percent-encoded URLs would let drift, so a kit command now
  writes them ([#160]).

## Decision

- **As of 2026-12-10**, from the six `packages/*/README.md`, the root
  `README.md` and a probe of every badge URL that day.

### Package READMEs

- **One badge row right under each README's `#` title**, before its intro
  bullets, one badge per line in plain Markdown, as the root README places its
  own row.
  - No two badge lines fit in 80 columns together, so Prettier's
    `proseWrap: "always"` leaves the row as it is; a badge line short enough
    would join its neighbor.
- **The badges, sorted by label, ignoring case and a leading emoji:**
  - `CI`: `ci.yml`'s status on `main`, linking to its runs there.
  - `coverage`: a static `100%`, linking to the same runs; true while
    `vitest.config.ts` calls `jj-kit-vitest-config`'s `createConfig`, which sets
    `thresholds: { 100: true }`, since `CI` fails below it.
    - **Rejected: Codecov or Coveralls**, which read "unknown" and "repository
      not found", since nothing uploads a coverage report.
  - `downloads`: npm downloads a month; it reads "package not found or too new"
    until npm's counts start.
    - **Rejected: total downloads (`npm/dt`)**, which shields.io redirects to an
      18-month count, saying less about current use than a month's.
  - `GitHub`: a static `jjloneman/jj-kit`, linking to the package's folder, so a
    reader on npmjs.com reaches the source in one click.
    - **Rejected: open issues and repo size, and stars and last commit by
      default**, which describe the whole repo, not the package; a README can
      ask for the last two, the last commit then being its own folder's (see
      [What a row can ask for](#what-a-row-can-ask-for)).
  - `last updated`: the time since the latest publish, the owner's pick; a
    stable package not republished for months may read as abandoned.
  - `license`: the published license, linking to the repo's `LICENSE`.
  - `node`: the `engines.node` range.
  - `npm`: the latest version, linking to the npm page.
    - **Rejected: a GitHub release badge** filtered to the package's tags, which
      shows the whole `<name>@<version>` tag and repeats `npm`.
      `"release": true` shows the repo's latest release, on a README at the root
      only.
  - `📚 OKF`: the decisions bundle's OKF version, read from `main`'s
    `docs/decisions/index.md` through shields.io's dynamic regex
    badge[^shields-dynamic-regex], linking to the record behind the package's
    design.
    - The 📚 emoji in its default label stands in for a logo, since Simple Icons
      has no OKF icon and shields.io's `logo=` takes no emoji; the emoji is
      drawn as text, so it looks different on each system.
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
    builds and tests with, not a minimum, capturing only `MAJOR.MINOR.PATCH`, as
    the root's does, as of 2026-12-13 ([#160]).
    - **Rejected: a static `pnpm: required`**, which the owner found less useful
      than a version, and **`github/package-json/packageManager`**, which shows
      the `pnpm@` prefix too.
  - `provenance`: `signed` while the latest version on npm lists a SLSA
    provenance attestation, read from the registry through the regex badge,
    linking to the npm page, whose Provenance box shows the
    build[^npm-provenance].
    - It takes the `npm` logo until Simple Icons has a Sigstore icon ([#127]).
  - `types`, on every package but `jj-kit-tsconfig` and `jj-kit-zsh-lint`, which
    have none: `bundled` while the latest version's npm metadata has a `types`
    entry naming a `.d.ts`, `.d.mts` or `.d.cts` file, top-level or in
    `exports`, read through the regex badge; either form means the package ships
    its own types.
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
- **Rejected: linking each package README's `#` title to its folder:** on GitHub
  the title would link to the folder the reader is in, on npmjs.com the `GitHub`
  badge already links there, and the edit would release all six.

### What a row can ask for

- **As of 2026-12-15**, from `packages/readme-badges/src/` and runs over copies
  of okf-tools, safe-fns, commentsmith and pam-duo-macos-updater, the first
  three of which kept such badges by hand ([#224], [#225]).
- **Either row takes one boolean per badge**, all off by default, acting the
  same in both ([#225]):
  - `codeql`: `codeql.yml`'s status on the branch, linking to its runs.
    - It fails on GitHub's default CodeQL setup, which has no workflow file for
      the command to find; `custom` covers that one, since shields.io reads it
      as `github-code-scanning%2Fcodeql`.
    - **Rejected: `codeql` as a file name**, or finding default setup, which no
      local file shows.
  - `dependencies`: a static count of the names in the README's own
    `dependencies` and `optionalDependencies`, each once, green at 0 and blue
    otherwise, linking to that `package.json`.
    - **Rejected: failing above 0**, so a repo with any could never show it.
  - `lastCommit`: the time since the branch's last commit to the README's
    folder, or to the whole repo at the root.
    - It fails in a folder whose name shields.io's `last-commit` route refuses,
      such as one with a space or an accented letter, as of 2026-12-15 ([#237]).
      Encoding the name twice gets past the route's check, but the badge then
      reads "no commits found".
    - It fails on a branch with a `#` in its name too, which that route answers
      with "badge not found" however it's encoded, as of 2026-12-15 ([#241]).
      - **Rejected: leaving the branch out of the route**, which reads the
        repo's default branch, and shows another branch's date unseen when
        `--branch` isn't it.
    - **Rejected: writing the badge anyway**, which would read "invalid query
      parameter: path" while `--check` passes.
    - **Rejected: shields.io's dynamic JSON badge over GitHub's API**, which
      resolves but shows a raw timestamp and needs a second way to build the
      badge.
    - **Rejected: the whole repo's last commit on a package's README**, which
      says nothing about the package.
  - `prettier`: the version the root pins, read as `TypeScript`'s is.
  - `release`: the repo's latest GitHub release. It fails for a README in a
    folder, since in a monorepo the latest release may be another package's.
    - **Rejected: requiring a `release.yml`**, since a release made by hand
      needs no workflow, and a workflow doesn't mean a release exists.
  - `stars`: the repo's GitHub stars, with `style=flat`, since shields.io draws
    this one badge in its white `social` style otherwise.
  - `vscode`: the README's own `engines.vscode` range, read live through
    shields.io's dynamic JSON badge[^shields-dynamic-json], so no pattern can
    misread it.
    - It has no logo, since shields.io draws none for VS Code.
    - **Rejected: a static badge**, to rewrite with each bump of the range.
  - **Rejected: names with their source, such as `githubRelease`**, longer, and
    unlike `scorecard` and `typescript`.
  - **Rejected: the package row only**, which a `private` repo such as
    pam-duo-macos-updater couldn't use.
- **`custom` lists badges the kit doesn't make**, in either row, each an object
  with `alt`, `image`, `label` and `link` ([#225]).
  - `label` only places the badge in the package row; the text drawn comes from
    `image`. Two badges with one label both show, the kit's own first.
  - `image` is a whole URL on `https://img.shields.io/`, so a pasted one works
    as it is and the first run's pattern reads it back; `link` is any `https://`
    URL.
    - **Rejected: a shields.io path**, for which every pasted URL would need
      trimming.
    - **Rejected: an image on any host**, unlike the rest of the row, and short
      enough that Prettier could join two on one line.
  - **Text or a URL that could break the row fails the command**, naming the
    entry and its field: brackets, a backslash, a backtick, `<`, `^`, `{` or
    `$$` in `alt`, anything a URL must percent-encode, `;` and brackets
    included, and `%00` in `image`.
    - **Rejected: escaping the text**, which reads worse in the README than a
      message asking for another character.
    - `%00` anywhere in an image's URL makes GitHub's renderer drop the image,
      leaving its alt text ([#236]); a link holding one renders intact.
      - **Rejected: refusing it in `link` too**, or every control byte in
        `image`, which would refuse URLs that render intact.
  - **npmjs.com shows a custom badge as GitHub does**, so the checks need only
    one renderer ([#236]).
    - **As of 2026-12-16**, npm renders a README through GitHub's
      API[^npm-readme], and the HTML two package pages held was
      `POST /markdown`'s output, in its default mode, for the README in the
      published tarball:
      - `@jjloneman/jj-kit-readme-badges@0.2.1`: 32,460 bytes, SHA-256
        `5d239c4b34d8ef7b606c3d04b25a1d134fadfdf7e1ee8d81b9f6c34a2ab69c19`;
      - `webpack@5.113.0`: 193,955 bytes, SHA-256
        `5208c677e493de7ca98a9336e8bcf773bc11b40d2eac72005ee2d3b2ba58ab18`, once
        each repo-relative link is rewritten to
        `https://github.com/webpack/webpack/blob/HEAD/`, as npm does; a custom
        badge's URLs are always absolute.
    - The page's script holds that HTML in
      `window.__context__.context.readme.data`. What the first page then showed
      differed in small ways, such as each heading's anchor icon, but held its
      12 badges unchanged.
    - GitHub's README view gives the same 12 badges for the first README as the
      API does.
    - Every printable ASCII character, pair of ASCII punctuation,
      percent-encoded byte and Unicode character the checks allow went through
      `POST /markdown` in badges side by side, and the punctuation and encoded
      bytes in whole rows too. Each badge came out as one link around one image,
      with both URLs intact but for a `%00` image's, whose `src` was empty.
    - **Inferred, not seen on npmjs.com:** how it shows most of those
      characters, since the two pages' badges hold only a few, such as `%`, `@`
      and `~`.
    - Paired emphasis such as `**a**`, an entity such as `&amp;` and a Unicode
      noncharacter in `alt` change only the alt text a reader gets.
      - **Rejected: refusing them**, since the badge stays whole.
    - **Rejected: publishing a package to look at**, or waiting for a kit README
      that holds a custom badge, each of which shows one badge, not every
      character.
    - **Rejected: a test that calls GitHub's API**, which would need a token in
      CI and fail whenever GitHub does.
  - **Rejected: only `custom`, with no new badges built in**, since the command
    can't check that a custom badge resolves, and one copied into several repos
    drifts.
- **Rejected: a bundle size badge**, since Bundlephobia was rate-limited again
  on 2026-12-15; **weekly downloads**, which the monthly badge covers;
  **Libraries.io and Snyk**, which read "invalid" and "badge not found" that
  day; and **ESLint's and Vitest's versions**, whose badges name the tool.
- **`"scorecard": true` and `"typescript": true` add the repo row's own
  `OpenSSF Scorecard` and `TypeScript` badges to a package's row**, the same
  image, alt text and link, sorted by label like the rest.
  - They describe the whole repo, as the stars badge does, so they're off unless
    asked for: they suit a repo that is its one package, whose npm page is the
    repo's README. None of jj-kit's own packages asks.
  - **Rejected: showing them whenever their files exist**, or whenever the
    README is the repo's root one, which would change rows already written.
  - **Rejected: a list naming extra built-in badges**, a second way to turn one
    on beside `"pnpm": true`, and **one switch for both**, which a repo with
    only one of the two couldn't use.
  - **Rejected: `"set": "repo"` for such a repo**, which drops every npm badge.
- **`okfLabel` replaces the `📚 OKF` badge's whole label**, emoji included, and
  the badge sorts by it, so a README that already has a badge by that name, such
  as one for the spec version a tool follows, doesn't show two.
  - It must hold a letter or a digit, with no line breaks or control characters
    and no space at either end, and it's an error without `okf`; the alt text
    stays.
  - The command doesn't look for another badge with the same label.
  - **Rejected: `okf` as a path or an object**, two shapes for one setting; **a
    map of labels**, which suggests every label can change; and **adding the 📚
    to whatever text is given**, so the setting wouldn't read as the badge does.
- **A setting whose file is missing fails the command**, naming it, as
  `coverage`, `okf` and `pnpm` do.
  - **Rejected: leaving the badge out**, as the repo row does for a badge it
    shows unasked, since a renamed workflow would drop it unseen and `--check`
    would still pass.

### The root README

- **It keeps its own row, in its own order**, not sorted by label: `CI`,
  `license`, `OpenSSF Scorecard`, `node`, `pnpm`, `TypeScript`, `lint`, `tests`.
  - The repo-level badges stay together, before the toolchain ones.
  - With every opt-in badge, it reads `CI`, `CodeQL`, `license`,
    `OpenSSF Scorecard`, `release`, `stars`, `last commit`, `dependencies`,
    `node`, `pnpm`, `TypeScript`, `VS Code`, `lint`, `Prettier`, `tests`, then
    the custom ones in list order.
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
  - In a consumer, that file is its caller of the kit's reusable
    `scorecard.yml`, which
    [Consuming the kit](../references/consuming.md#scorecard) says to name
    `scorecard.yml`, so the badge appears with it in a repo's row ([#162]); a
    package's row also needs `"scorecard": true`.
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
  `### [jj-kit-git-hooks](packages/git-hooks)`, and each reusable workflow's to
  its file, as `### [scorecard](.github/workflows/scorecard.yml)`.
  - GitHub builds a heading's anchor from its text, dropping
    markup[^github-section-links], so the table of contents and each action's
    `homepage` fragment still resolve.
  - **Rejected: absolute `tree/main` links**, which point at `main` from any
    branch or fork, unlike the README's other in-repo links.
- **Each package heading has its `npm` version badge on the line below it**, the
  same badge its own README shows, with alt text naming the package, such as
  `jj-kit-git-hooks on npm`, since the packages would otherwise share one.
  - **Rejected: six badges in the top row**, which would mix repo facts with
    package versions, each needing its package in its label; **a badge inside
    the heading**, which puts an image in the heading's anchor text; and **a
    table of versions**, which repeats the six headings.
  - **Rejected: version badges for the actions**, which aren't on npm; a GitHub
    tag badge shows the whole `<name>@<version>` tag.

### How the rows are written

- **As of 2026-12-15**, from `packages/readme-badges/src/` and the ten READMEs
  it writes ([#160], [#225]).
- **`jj-kit-readme-badges` writes each row between two marker lines**,
  `<!-- jj-kit-badges:start -->` and `<!-- jj-kit-badges:end -->`, each with a
  blank line between it and the row, the one shape Prettier leaves as it is.
  - The first run puts them right under the `#` title, replacing the hand row
    there; the rest of the README is never touched, its line endings included.
  - A run with no shields.io badge, such as a logo alone, stays below the row;
    one that mixes them with another image link fails the first run, since
    replacing it could lose that link and keeping it would leave two rows.
  - Markers inside a code fence don't count, and a README with no `#` title, or
    any markers but one pair in order, fails the command.
- **`packages/readme-badges/src/badges.ts` is the source of truth for the set**:
  one definition per badge, holding its label, URL, alt text, link and when it
  applies; a badge change is an edit there plus its reason here, never a hand
  edit of a row; a one-off badge is an entry in that README's `custom`.
- **It reads only local files, never the network**, so it runs the same in CI
  and offline: the README's own `package.json`, with `publishConfig`'s entry
  points laid over it in a pnpm repo as `pnpm pack` does, and the repo root's
  `package.json`, `pnpm-workspace.yaml` and `okf.config.json`.
  - **The `📚 OKF` badge's bundle must be one okf-tools' settings name**, in
    `okf.config.json` when the repo has one, else in `package.json`'s `okf` key
    ([#257]).
    - `jsonc-parser`, the package's one runtime dependency, reads that file's
      comments, as [Why git hooks ship as a package](git-hooks-package.md) says.
- **A folder's or record's path goes into a URL as git holds it** ([#240]),
  since GitHub finds a path only by its exact bytes, as of 2026-12-15.
  - macOS can keep a name in decomposed Unicode that git commits composed, so a
    decomposed name is composed, as git does it, when the composed one leads to
    the same folder; on Linux the two are different names, so it stays as
    written.
    - A repo whose git holds decomposed names still gets URLs that don't resolve
      when the command runs on macOS; `--check` on Linux then reports the row.
  - An `okf` path with a backslash fails the command, since GitHub reads `%5C`
    as part of a name.
  - **Rejected: always composing the name**, or `normalize("NFC")` alone, which
    also swaps look-alike characters and reorders marks git keeps; either breaks
    a URL that resolves.
  - **Rejected: failing on a decomposed name**, when its URL can be written.
  - **Rejected: asking git for the name**, which is exact, but the command reads
    only files and would need git beside it.
  - **Rejected: turning a backslash into `/`**, so the manifest keeps one way to
    write a path.
- **Per-README facts and choices the files can't give live in that
  `package.json`'s `jj-kit.badges`**: the OKF record the `📚 OKF` badge links
  to, whose folder is the bundle it reads, and that badge's label; whether the
  package's commands run pnpm; the coverage gate; which opt-in badges a row
  shows, and its custom ones; and the set, when the default is wrong.
  - Options carry only repo-wide facts, the branch and the CI workflow's file,
    so one run over several READMEs needs no per-file options.
  - `--branch` takes any name git allows that `custom`'s `alt` would take too,
    so one with a letter or a digit and nothing that could break the row, since
    three alt texts name the branch; every URL holds it percent-encoded, with
    its `/` kept ([#241]).
    - **Rejected: only letters, digits, `.`, `_`, `-` and `/`**, as before,
      which left a repo on a branch such as `release/v1#2` with no badges.
- **A `private` manifest gets the repo row, any other the package row.**
- **A badge appears only when what it reads exists**, so none reads "not found"
  for a reason the repo could see: `CI` and `OpenSSF Scorecard` need their
  workflow, `license` a `LICENSE` file, and every badge that reads npm a
  manifest that isn't `private`.
  - `release` and a custom badge can't be checked from local files.
  - In a package's row, `OpenSSF Scorecard` and `TypeScript` also need their
    setting, and a setting whose file is missing fails the command, in either
    row for the settings both take.
  - `types` needs a `types` key, top-level or an `exports` condition, naming a
    declaration file, since its pattern reads that key from npm.
- **Each regex badge's pattern runs over the local file it will read remotely**,
  and must capture the value the file states, so a quoted version, a range, a
  trailing comment or a `+sha512` suffix fails the command instead of rendering
  a broken badge.
  - Both rows' `TypeScript` badge reads the `catalog:` block's `typescript`
    entry, or else the root's `typescript` dev dependency, never a package's
    own, and the `Prettier` badge reads `prettier`'s the same way.
- **jj-kit runs it from source over its ten READMEs**, in `pnpm check` after the
  formatter and with `--check` in CI's `🧹 Lint & format` job, as `.githooks/`
  run `jj-kit-git-hooks`.
- **This reverses an earlier rejection of a shared generator**, which held while
  the rows were jj-kit's alone: the row changed rarely, and a wrong package name
  showed up as a broken badge; a set meant for every repo of the owner's drifts
  as soon as it's copied.
- **Rejected: a documented template in `consuming.md`**, which is still copied
  by hand, percent-encoded regex badges included.
- **Rejected: an ESLint rule over Markdown**, since `jj-kit-eslint-config` lints
  no Markdown today, so every consumer's lint would parse Markdown for one rule,
  and a whole-row autofix would sit beside Prettier's Markdown formatting.
- **Rejected: a bin in `jj-kit-git-hooks`**, which would tie README badges to
  the hooks package's releases and install hooks where none are wanted.
- **Rejected: per-README options for the record and `pnpm`**, since a `--check`
  over several READMEs can't carry per-file options, so a write with one and a
  check without it would disagree.
- **Rejected: a remark or markdown-magic plugin**, another third-party tool
  under the dependency moratorium, with its own config, for a job a small
  command does.
- **Rejected: calling shields.io or npm from the command** to check a badge
  resolves, which would make CI flaky and slow, and fail a new package's
  `downloads` for days.

### Every README

- **Every logo is a Simple Icons slug with `logoColor=white`**; a badge whose
  tool Simple Icons lacks has none, such as `OpenSSF Scorecard`, and a custom
  badge's look is its own URL's.
  - An icon missing from shields.io's pinned `simple-icons` draws the badge with
    no logo, rather than breaking it.
- **Every badge has alt text naming it**, such as `npm version`.
- **The regex badges percent-encode their patterns**, `(` and `)` included,
  since a raw `)` ends the Markdown link early, and a custom badge's parentheses
  are encoded for it.

## Why

- A row read live from npm and GitHub never drifts from a hand-typed number; in
  the package rows only `coverage`, `dependencies` and `GitHub` are static, each
  stating a fact the repo's own files hold.
- The root row's `node`, `lint` and `tests` stay static: `node` is the
  `engines.node` major the kit requires, and `lint` and `tests` name tools, not
  versions, so each changes only with a deliberate edit to the kit's setup.
  - `Prettier` shows its version, as `TypeScript` does, only where asked.
- A badge that could mislead stays out, even though the owner asked for many.
- Sorting by label makes each row predictable, so the package rows read alike,
  but for opt-in badges and a label the repo sets.
- A version badge for a tool the repo runs shows a full `MAJOR.MINOR.PATCH`,
  never a major or a minor line alone, so it states the exact version; `VS Code`
  shows the `engines.vscode` range.
- Linked headings and a version badge per package let a reader of the root
  README reach a package's source and its npm page in one click each.

## Consequences

- A package README change ships in that package's tarball, so a badge change
  there releases every package it touches; the root README ships in none.
- A new or renamed package or action folder needs its root README heading
  linked, and a new package its `npm` version badge there too.
- A PR that adds or drops a required peer, or makes one optional, changes that
  package's row, which `pnpm check` rewrites and CI's `--check` catches.
- A PR that lowers the coverage gate changes every package's
  `jj-kit.badges.coverage`.
- Renaming `docs/decisions/index.md` or the root `package.json`'s
  `packageManager` field breaks the `📚 OKF` or both `pnpm` badges; moving the
  `typescript` catalog entry, writing it as a range, or adding a comment after
  it breaks the root's `TypeScript` badge, and any package's that asks for one;
  the same goes for `prettier`'s entry where a row shows `Prettier`.
- Adding or dropping a runtime dependency changes a row that counts them, and
  renaming `codeql.yml` fails the command for one that shows its status.
- Both `pnpm` badges capture only `MAJOR.MINOR.PATCH`, so a corepack `+sha512`
  suffix in `packageManager` fails the command rather than showing.
- A new package's README needs the markers' first run and its `jj-kit.badges`; a
  new package also joins the command's README list in `pnpm check` and CI.
- The rows are for public repos: shields.io reads neither a private repo's
  GitHub API nor its `raw.githubusercontent.com` files.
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
- [#160], which generates the rows with `jj-kit-readme-badges`.
- [#224], which adds what a package's row can ask for.
- [#225], which adds the badges either row can ask for, and custom ones.
- [#236], which checks how npmjs.com shows a custom badge, and refuses `%00`.
- [#237], which encodes the folder in the URLs shields.io fetches.
- [#240], which writes a folder's and a record's path as git holds it.
- [#241], which encodes the branch in every URL.
- [#257], which reads okf-tools' settings from `okf.config.json` too.

[^github-section-links]:
    GitHub lowercases a heading's text, drops punctuation other than hyphens,
    turns spaces into hyphens, and removes markup, leaving only its contents.

[^npm-provenance]:
    npm shows a version's provenance, the build that made it and its
    transparency log entry, on the package page.

[^npm-readme]:
    npm renders a package's `README.md` as GitHub Flavored Markdown through
    GitHub's API, and updates it only when a new version is published.

[^npm-types-badge]:
    Checked on 2026-12-10, shields.io's npm types badge read `TypeScript` for
    `jj-kit-tsconfig`, which has no `types` field but a `typescript` dev
    dependency.

[^shields-dynamic-json]:
    shields.io's dynamic JSON badge fetches a JSON file and shows the value a
    JSONPath query finds in it.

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
[#160]: https://github.com/jjloneman/jj-kit/issues/160
[#162]: https://github.com/jjloneman/jj-kit/issues/162
[#224]: https://github.com/jjloneman/jj-kit/issues/224
[#225]: https://github.com/jjloneman/jj-kit/issues/225
[#236]: https://github.com/jjloneman/jj-kit/issues/236
[#237]: https://github.com/jjloneman/jj-kit/issues/237
[#240]: https://github.com/jjloneman/jj-kit/issues/240
[#241]: https://github.com/jjloneman/jj-kit/issues/241
[#257]: https://github.com/jjloneman/jj-kit/issues/257
