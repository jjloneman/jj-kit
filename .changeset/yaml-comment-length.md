---
"@jjloneman/jj-kit-eslint-plugin": minor
---

Let `max-comment-length` read YAML comments, under eslint-plugin-yml's `yml/yaml` language, and JSONC comments, under eslint-plugin-jsonc's `jsonc/x`, now an optional peer; a YAML tool's one-line directive, such as `# yaml-language-server:` or `# renovate:`, and a pin's trailing tag after a full commit SHA or `sha256` digest, such as `uses: <action>@<sha> # vX.Y.Z`, are left alone.
