---
"@jjloneman/jj-kit-eslint-plugin": minor
"@jjloneman/jj-kit-eslint-config": minor
---

Add `max-regex-length`, which reports a regex that runs past 80 columns, where Prettier can't wrap it, and splits a long alternation into one `String.raw` piece per line, keeping its source and flags; the plugin now depends on `@eslint-community/regexpp` at ESLint's own range, and the config turns the rule on through `recommended`.
