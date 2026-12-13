---
"@jjloneman/jj-kit-eslint-config": patch
"@jjloneman/jj-kit-eslint-plugin": patch
---

`pinned-uses` now reports a digest-pinned image Renovate reads but never moves on purpose, each with its own message: one with no tag, an empty tag or `latest` (`imageTag`), whose digest follows `latest` across major versions; one with a `$` (`imageVariable`), which Renovate skips; and one named `jjloneman/jj-kit` or under it (`imageKit`), which the kit's preset turns Renovate off for. Write `docker://<image>:<tag>@sha256:<digest>`; an image with an empty name is reported as unpinned.
