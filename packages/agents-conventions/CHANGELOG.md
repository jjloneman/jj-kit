# @jjloneman/jj-kit-agents-conventions

## 0.1.0

### Minor Changes

- ✨ **agents-conventions:** Add the `jj-kit-agents-conventions` command, which writes the conventions all the kit's repos share into `AGENTS.md`, between two marker comments, and leaves the rest of the file as it was. `--check` fails when they're missing or out of date, `--list` prints each rule's name, and a comment such as `<!-- jj-kit-conventions:off issues/branches: <reason> -->` switches one off. (3833b7e)
