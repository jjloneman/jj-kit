---
"@jjloneman/jj-kit-eslint-config": minor
---

Turn `jj-kit/max-comment-length` on for every YAML, JSON, JSONC and JSON5 file, so a comment there past column 80 fails lint, unless no wrap could fit it, it's a tool's directive, or it's a pin's trailing tag; a repo with long YAML or JSONC comments must wrap them.
