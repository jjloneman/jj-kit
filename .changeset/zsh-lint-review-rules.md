---
"@jjloneman/jj-kit-zsh-lint": minor
---

Add six rules: `exit_trap_covers_signals`, `git_paths_use_z`, `mktemp_is_checked`, `no_negated_pipeline`, `no_nested_substitution` and `no_prompt_data`. Each is on at once, so a repo may see new findings: fix them, exempt the file with an issue, or name the rule in `DISABLED_RULES`.
