---
"@jjloneman/jj-kit-git-hooks": minor
---

`jj-kit-pre-commit` finds a repo's OKF bundles in `okf.config.json` too, the file okf-tools 0.9 reads in place of `package.json`'s `okf` key, comments and trailing commas included, so a repo that keeps its settings there still has its staged records fixed. An `okf.config.json` that's broken or names no bundle stops a commit of any Markdown file with okf's own error. The package now depends on `jsonc-parser`.
