---
"@jjloneman/jj-kit-git-hooks": minor
---

✨ **git-hooks:** `jj-kit-pre-commit --okf <file>` names the okf command to run, a JavaScript or TypeScript file from the repo root, for a repo that can't install okf-tools, such as okf-tools itself. A repo that keeps OKF records with neither okf-tools nor `--okf` now stops a commit of any Markdown file, where it skipped the records without a message; `--no-okf` skips them on purpose. The unlisted flags `--eslint` and a bare `--okf`, which did nothing, are now errors.
