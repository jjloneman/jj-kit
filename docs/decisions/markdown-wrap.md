---
type: Decision
title: "How Markdown is wrapped"
description:
  "Prettier wraps Markdown at 80 columns, frontmatter included, through a
  `proseWrap` override in `jj-kit-prettier-config`, for Markdown files only,
  that leaves changesets and changelogs unwrapped, so each summary stays one
  line."
tags:
  - changelog
  - changesets
  - formatting
  - frontmatter
  - jj-kit-prettier-config
  - markdown
  - okf-tools
  - prettier
  - verification
  - yaml
sources:
  - id: prettier-prose-wrap
    resource: https://prettier.io/docs/options#prose-wrap
    title: Prettier options, prose wrap
status: stable
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-24T19:18:45Z" }
verified:
  - { by: "human:jjloneman", at: "2026-12-01T00:04:14Z" }
  - { by: "human:jjloneman", at: "2026-12-24T22:37:38Z" }
---

# How Markdown is wrapped

- Code already wrapped at Prettier's default `printWidth` of 80, but Markdown
  kept each bullet on one line, however long, under the default
  `proseWrap: "preserve"`[^prettier-prose-wrap].
- The owner wants Markdown at 80 too, so files read well side by side in GitHub
  and VS Code, as their other repos' Markdown already does.

## Decision

- **An override for `**/*.md` sets `proseWrap: "always"`**, since 2026-11-25 in
  the root `prettier.config.ts`, and since 2026-12-24 in
  `jj-kit-prettier-config`'s `OVERRIDES`, so every repo on the kit gets it
  ([#263]; see [What the shared Prettier config holds](prettier-config.md)).
  - `printWidth` stays at its default of 80.
    - **Rejected: `printWidth: 80` in the override**, which would hold Markdown
      narrower than the code in a repo with a wider `printWidth`.
  - Prettier matches the globs against the path from the consumer's own config
    file, not the package; checked by run from the packed package, in a
    subfolder too.
  - **Rejected: covering Prettier's other Markdown extensions**, such as
    `.markdown`, and MDX: as of 2026-12-24, none of the 8 consumers with a local
    checkout has such a file.
  - **Rejected: setting it at the top level.** `proseWrap` also rewraps YAML's
    folded scalars, so `ci.yml`'s `concurrency.group` and `release.yml`'s
    `run: >-` command were split mid-expression.
- **A record's frontmatter wraps too**, since Prettier formats it as YAML with
  the same options; a long `description` starts on the line after its key.
  - **Rejected: `embeddedLanguageFormatting: "off"` for `*.md`.** It keeps
    frontmatter on one line, but also stops Prettier formatting code blocks
    inside Markdown.
- **Changesets (`.changeset/*.md`, in any folder) are excluded**, so a summary
  written on one line reaches `CHANGELOG.md` as one line.
  - `.changeset/README.md` is an ordinary doc, so it still wraps.
- **Every `CHANGELOG.md` is excluded too**, which the owner chose on 2026-12-24.
  - Changesets runs Prettier on each changelog it writes unless its `format` is
    `false`, so a repo that doesn't ignore the file would have its entries
    wrapped by the release job; read in `@changesets/format` 0.1.3's source.
  - **Rejected: only the top folder's changesets**, the rule until 2026-12-24,
    which leaves each repo a `.prettierignore` line to remember.
  - **Rejected: also excluding GitHub's issue and PR templates**, where a
    wrapped line shows as a line break, since none of the 8 consumers has one.
- **Agents still write each bullet as one line** and let `pnpm format` wrap it,
  as AGENTS.md says.
- **Tables, URLs and inline code in the body can't wrap**, so those lines may
  run past 80.
  - In frontmatter, Prettier may split inline code across lines.
- **The reflow left every record's `verified` stamp alone**, since it changed
  only line breaks, not wording.
  - `okf-verify` compares `generated.at` with `verified.at`, so the records
    still read as verified.

## Why

- One width for code and prose keeps every file readable in a split view.
- Wrapping frontmatter keeps code blocks in records formatted, which matters
  more than a one-line `description`.
- A changeset summary becomes a changelog line, and [#4]'s changelog formatter
  prefixes each line, so a hard-wrapped summary would split one entry.

## Consequences

- `grep '^description:'` no longer shows a record's description when it wraps;
  read the frontmatter instead, as for `tags` (see
  [How a record's tags are laid out](tags-layout.md)).
- Each bundle's index entries wrap over several lines too.
- A ` ```yaml ` code block in Markdown is formatted with the same options, so a
  long folded scalar in a snippet, such as a `run: >-` command, is rewrapped;
  the command means the same, since folding joins lines with a space.
- A footnote too long for its label's line moves to the next line, indented;
  GitHub renders it the same.
- jj-kit's `prettier.config.ts` re-exports the shared base and adds nothing;
  from 2026-11-28 to 2026-12-24 it kept this override on top ([#7]).
- An `.editorconfig` with `max_line_length = off` for Markdown gives Prettier no
  width, so the override joins lines instead; checked by run.

## Links

- [#17], which made the change.
- [#7], which kept it on top of the shared Prettier config.
- [#263], which moved it into that config.

[^prettier-prose-wrap]:
    Prettier's `proseWrap` defaults to `"preserve"`, which leaves Markdown line
    breaks as written; `"always"` wraps prose at `printWidth`.

[#4]: https://github.com/jjloneman/jj-kit/issues/4
[#7]: https://github.com/jjloneman/jj-kit/issues/7
[#17]: https://github.com/jjloneman/jj-kit/issues/17
[#263]: https://github.com/jjloneman/jj-kit/issues/263
