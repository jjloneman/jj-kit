---
type: Decision
title: "How a record's tags are laid out"
description:
  "A record's `tags` are a YAML block list, one `- tag` per line, sorted
  alphabetically, naming the 5 to 10 specific subjects that matter most, each
  from the bundle's tag vocabulary; not a one-line flow list."
tags:
  - formatting
  - frontmatter
  - okf
  - prettier
  - tags
  - yaml
sources:
  - id: okf-tools-choosing-tags
    resource: https://github.com/jjloneman/okf-tools/blob/v0.9.0/README.md
    title: okf-tools 0.9.0 README, Choosing tags
  - id: okf-tools-tags-layout
    resource: https://github.com/jjloneman/okf-tools/blob/main/docs/decisions/tags-layout.md
    title: okf-tools, How a record's tags are laid out
  - id: prettier-print-width
    resource: https://prettier.io/docs/options#print-width
    title: Prettier options, print width
status: stable
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-19T23:22:22Z" }
verified:
  - { by: "human:jjloneman", at: "2026-12-01T00:04:14Z" }
  - { by: "human:jjloneman", at: "2026-12-19T23:42:21Z" }
---

# How a record's tags are laid out

- Tags are how an agent finds the records that bear on a change, so a record
  with too few, or tags no one can grep, goes unread.
- OKF records often keep `tags` as a one-line flow list, `tags: [ci, releases]`,
  which Prettier rewraps once the line passes 80 columns[^prettier-print-width].

## Decision

- **As of 2026-11-25, in both of this repo's bundles.**
- **`tags` is a YAML block list**, right after `description`, one `- tag` per
  line:

  ```yaml
  tags:
    - changesets
    - ci
    - releases
  ```

  - **Rejected: a one-line flow list** (`[a, b]`). Prettier breaks a long one
    into one bracket and one tag per line, so a record's layout would flip once
    its list crosses 80 columns.
  - **Rejected: a wider Prettier `printWidth` for Markdown,** which would only
    move the cap, and would also rewrap code in record bodies.

- **Tags are sorted alphabetically**, lowercase kebab-case.
- **A record has 5 to 10 tags**, the owner's pick of 2026-12-19 ([#257]): the
  specific subjects that matter most in it (a tool, a file, a setting, a
  workflow), not only its area.
  - okf-tools' `recommended-tags` preset fails a record outside
    that[^okf-tools-choosing-tags].
  - **Rejected: a tag for every specific subject**, the rule from [#3] until
    then, under which 17 records had more than 10 and one had 34. A search by
    tag then found records that only mention the subject.
- **Every tag comes from its bundle's tag vocabulary**, in the bundle's
  `index.md`.
  - A new tag is added to the vocabulary, with a one-line meaning, before a
    record uses it.

## Why

- A block list holds at any length with no Prettier config, and diffs one tag
  per line.
- okf-tools reached the same layout for its own bundle[^okf-tools-tags-layout];
  the owner chose it here on [#3].
- A tag on most records helps no search[^okf-tools-choosing-tags], so each
  record keeps the ones a reader would look for it by.
- Sorted tags make a missing or duplicate one easy to spot in review.

## Consequences

- `grep '^tags:'` no longer shows a record's tags; read them from the
  frontmatter instead.
- `changeset-every-pr.md`, which [#12] wrote with a flow list, moved to the
  block layout here, so it went back to `status: draft` for the owner to sign
  off again.
- A subject a record only mentions, such as one package in the architecture
  page, is found by searching the text, not the tags.
- A change to a record's subjects updates its tags in the same PR, and its index
  line if the description changes.

## Links

- [#3], which chose the layout.
- [#257], which set the count at 5 to 10.

[^okf-tools-choosing-tags]:
    "Choosing tags" asks for 5 to 10 specific tags on each record and says why a
    common one doesn't help, and "House rules" lists what `recommended-tags`
    turns on.

[^okf-tools-tags-layout]:
    okf-tools recommends a block list for `tags`, since Prettier rewraps a long
    flow list.

[^prettier-print-width]:
    Prettier's `printWidth` defaults to 80, the line length it wraps at.

[#3]: https://github.com/jjloneman/jj-kit/issues/3
[#12]: https://github.com/jjloneman/jj-kit/issues/12
[#257]: https://github.com/jjloneman/jj-kit/issues/257
