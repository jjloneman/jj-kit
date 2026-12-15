---
"@jjloneman/jj-kit-eslint-config": minor
"@jjloneman/jj-kit-eslint-plugin": minor
---

Let `eslint --fix` wrap the simple comments `jj-kit/max-comment-length` reports in JavaScript and TypeScript: a one-line `/** … */` comment of plain prose, with or without one trailing `@example`, becomes a starred block, and a `//` comment with no other `//` line beside it goes onto a second line when two are enough. Every other comment past the limit, such as a line inside a multi-line block, is still reported to wrap by hand.
