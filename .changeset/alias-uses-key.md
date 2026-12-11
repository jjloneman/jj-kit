---
"@jjloneman/jj-kit-eslint-config": patch
"@jjloneman/jj-kit-eslint-plugin": patch
---

`pinned-uses` reports a `uses` key written as an alias, such as `*u : <pin>`, and a `uses:` inside a mapping key, such as `? uses: <pin>`, whatever the value, since Renovate never reads one, and the pin check misses a `uses:` in a key and reads an alias key only by its anchor's name, so an unpinned value there could pass.
