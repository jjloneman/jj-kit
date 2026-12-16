---
"@jjloneman/jj-kit-git-hooks": minor
---

`jj-kit-pre-commit` runs `okf check --fix` on staged OKF records before ESLint and Prettier, in a repo whose `package.json` has `okf.bundles` and that installs okf-tools 0.7 or later: it fixes what `okf.rules` turns on, an `index.md` the record made out of date is added to the commit, an error left in either stops it, and `--no-okf` skips the step.
