---
"@jjloneman/jj-kit-eslint-config": patch
---

Let a comment sit between two imports of one group with the blank line above it that every comment takes: `perfectionist/sort-imports` sets `newlinesInside: "ignore"`, so it doesn't report that blank line as extra spacing, and `eslint --fix` doesn't loop between it and `@stylistic/lines-around-comment`; a repo that sets its own options on `sort-imports` repeats it.
