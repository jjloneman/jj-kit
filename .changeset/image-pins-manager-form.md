---
"@jjloneman/jj-kit-eslint-config": patch
"@jjloneman/jj-kit-eslint-plugin": patch
---

`pinned-uses` holds an image pinned by digest, `docker://<image>@sha256:<digest>`, to the form Renovate's github-actions manager reads, as it does a third-party pin: on the `uses:` key's own line, the value bare or quoted, with no YAML anchor, YAML tag or escape, and nothing after it but a ` #` comment, under `lockfile` too; any other form is reported with a new `managerImage` message, since its digest never updates.
