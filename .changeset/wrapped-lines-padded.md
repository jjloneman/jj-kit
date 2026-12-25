---
"@jjloneman/jj-kit-git-hooks": patch
---

Run ESLint's fix and Prettier a second time over the files Prettier changed, so a statement Prettier wraps gets the blank lines `@stylistic/padding-line-between-statements` asks for in the same commit. A commit now stops on an error ESLint reports only once its own fix and Prettier have run on the file, which only CI's lint caught before.
