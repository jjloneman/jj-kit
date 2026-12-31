---
"@jjloneman/jj-kit-agents-conventions": minor
---

Add the `jj-kit-agents-conventions` command, which writes the conventions all the kit's repos share into `AGENTS.md`, between two marker comments, and leaves the rest of the file as it was. `--check` fails when they're missing or out of date, `--list` prints each rule's name, and a comment such as `<!-- jj-kit-conventions:off issues/branches: <reason> -->` switches one off.
