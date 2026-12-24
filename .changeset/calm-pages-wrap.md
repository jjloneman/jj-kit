---
"@jjloneman/jj-kit-prettier-config": minor
---

Wrap Markdown at 80 columns in the base config, all but changesets and each `CHANGELOG.md`: a repo that didn't wrap its Markdown runs `pnpm format` when it takes this version, or its format check fails, and one with its own wrap for all Markdown deletes it, since it would still wrap changelogs; to turn it off, or leave a folder out, add an override with `proseWrap: "preserve"` after `...OVERRIDES`.
