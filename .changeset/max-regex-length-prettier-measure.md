---
"@jjloneman/jj-kit-eslint-plugin": patch
---

`max-regex-length` now measures a regex where Prettier leaves it in formatted code, checked by a corpus test that runs the rule and Prettier over the same regexes, so it reports regexes it missed, such as one in a template's `${}` or a ternary's branch, and, in unformatted code, no longer reports or splits one Prettier would fit, such as after a hanging indent or a four-space indent.
