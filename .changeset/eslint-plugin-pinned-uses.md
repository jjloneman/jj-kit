---
"@jjloneman/jj-kit-eslint-plugin": minor
---

Add `jj-kit/pinned-uses`, which reports a GitHub Actions `uses:` that's neither a local path, a digest-pinned image nor a full commit SHA with its `# vX.Y.Z` tag; it reads YAML, so `recommended` leaves it out, and `recommended` now turns on only the rules whose `meta.docs.recommended` is `true`.
