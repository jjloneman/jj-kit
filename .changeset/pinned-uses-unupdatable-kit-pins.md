---
"@jjloneman/jj-kit-eslint-plugin": patch
---

`jj-kit/pinned-uses` reports every pin of a path in jj-kit's repo that the kit's Renovate preset can't update: a kit pin with `# vX.Y.Z`, a kit exact tag under `lockfile`, a path in another case or outside `jjloneman/jj-kit/actions/<name>`, and a kit pin with an anchor, tag or escape on its value, on the line after `uses:`, or behind a quoted key.
