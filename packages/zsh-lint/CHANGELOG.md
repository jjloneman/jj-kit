# @jjloneman/jj-kit-zsh-lint

## 0.2.0

### Minor Changes

- ✨ **zsh-lint:** Add six rules: `exit_trap_covers_signals`, `git_paths_use_z`, `mktemp_is_checked`, `no_negated_pipeline`, `no_nested_substitution` and `no_prompt_data`. Each is on at once, so a repo may see new findings: fix them, exempt the file with an issue, or name the rule in `DISABLED_RULES`. (86ae6d3)

### Patch Changes

- 🔧 **zsh-lint:** A `}` that closes something else on a function's opening line, such as `${1}`, no longer ends the function there, so `no_argzero_in_function` and `function_limit` check its whole body. Stopping a run with a signal no longer prints a zsh warning. (efe5ad2)

## 0.1.0

### Minor Changes

- ✨ **zsh-lint:** Add `jj-kit-zsh-lint`, a linter for zsh scripts on macOS, with 39 rules, a `zsh-lint.config.zsh` for its settings, file classes and exemptions, and support for a repo's own rules. (ba8d877)
