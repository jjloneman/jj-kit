---
"require-changeset": minor
---

Fail a changeset whose summary opens with a hand-written label, such as `✨ **scope:**`, a gitmoji alone or `**Breaking:**`, in a repo whose Changesets config names `@jjloneman/jj-kit-changesets-changelog` as its `changelog`, since that formatter adds the label itself and the line would show it twice. The error names the changeset and the text to delete.
