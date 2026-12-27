# Rules that ban a form outright, each a regex over a masked view.

# Rejects Bash-only commands, variables and expansions by name.
rule_bash_only_forms() {
  local command_start='(^|[[:space:];&|(])' gap='[[:space:]]'
  local case_change='\$\{[A-Za-z_]+(\^\^|,,)'

  # `${!}` is the last job's process in zsh too, with or without an operator.
  local indirect='\$\{!([A-Za-z0-9_@*]|#\})'

  # A flag such as `-t` can take its value as a word of its own.
  local part="([^;&|[:space:]'\"]|'[^']*'|\"[^\"]*\")"
  local value_flag="-[a-zA-Z]*[Ndikntu]${gap}+${part}+"
  local read_options="read${gap}+((-${part}+|${value_flag})${gap}+)*"

  report_pattern bash_only_forms code \
    "${command_start}(mapfile|readarray|shopt|compgen)([[:space:]]|$)" \
    "this command doesn't exist in zsh"
  report_pattern bash_only_forms code \
    "${command_start}(declare[[:space:]]+-n|${read_options}-[a-zA-Z]*[ap])" \
    "this option means something else in zsh, or doesn't exist"
  report_pattern bash_only_forms expand \
    "\\\$\\{?(BASH_SOURCE|FUNCNAME|PIPESTATUS)|${case_change}|${indirect}" \
    "this is empty or an error in zsh"

  return 0
}

# Moves branches into `if` bodies, which the coverage tracer can see.
rule_every_branch_is_if() {
  if ! LC_ALL=C /usr/bin/awk -f "${LINT_DIR}/strip_tests.awk" \
    "${VIEW_DIR}/code" > "${VIEW_DIR}/branch"; then
    tool_error "could not build the branch view"

    return 2
  fi

  report_pattern every_branch_is_if branch '&&|\|\|' \
    "use an if, as a tracer can't see inside && or ||"

  return 0
}

# Keeps `source` out of the files root runs, which must be self-contained.
rule_helper_sources_nothing() {
  if matches_any "${CURRENT_FILE}" "${ROOT_RUN_FILES[@]}"; then
    report_pattern helper_sources_nothing code \
      '(^|[[:space:];&|(])(source|\.)[[:space:]]' \
      "root must never run a file this user can write"
  fi

  return 0
}

# Requires a template, because macOS `mktemp` ignores TMPDIR without one.
#
# - One that ends its line or its substitution counts wherever it is, as any
#   word before it, such as `sudo`, may run it. A lookup, such as
#   `command -v mktemp`, runs nothing, so it's taken out first.
#
# - One that a redirect or another command follows counts only as a command of
#   its own, as no pattern can tell what `sudo` runs from what it's told.
rule_mktemp_has_template() {
  local gap='[[:space:]]'
  local mktemp_command="mktemp(${gap}+-[a-zA-Z]+)*${gap}*"
  local at_end="(^|[[:space:];(])${mktemp_command}(\\)|\$)"

  if ! write_lookup_free_view; then
    return 2
  fi

  set_command_position
  report_pattern mktemp_has_template statement_commands \
    "${at_end}|${COMMAND_POSITION}${mktemp_command}([0-9]?[<>]|[;&|]|\$)" \
    'give mktemp a template, built from ${TMPDIR:-/tmp}'

  return 0
}

# Rejects `$(...)` in a declaration, whose status is always 0.
rule_no_assign_on_declare() {
  local keyword='(local|typeset|declare|float|integer|readonly|export|private)'

  # Stopping at `;` allows `local name; name="$(cmd)"`, and $(( )) is arithmetic
  # rather than a command. The statement view joins continued lines.
  report_pattern no_assign_on_declare statement \
    "(^|[[:space:];])${keyword}[[:space:]][^;]*\\\$\\(([^(]|\$)" \
    "declare first, then assign, or the command's failure is hidden"

  return 0
}

# Rejects backticks, in double quotes and heredocs too, where they still run.
rule_no_backticks() {
  report_pattern no_backticks expand '(^|[^\])`' 'use $(...)'

  return 0
}

# Rejects `emulate -L` with no options, which turns off no_unset.
rule_no_bare_emulate_l() {
  report_pattern no_bare_emulate_l code \
    'emulate[[:space:]]+-L([[:space:]]+zsh)?[[:space:]]*($|[;&|])' \
    "this turns off no_unset inside the function"

  return 0
}

# Requires braces on variables, because zsh reads what follows a bare name.
rule_no_bare_variable() {
  report_pattern no_bare_variable expand '\$[A-Za-z_0-9]' 'use ${name}'

  if ((BRACES_SPECIAL_PARAMETERS)); then
    report_pattern no_bare_variable expand '\$[?@]' 'use ${?} or ${@}'
  fi

  return 0
}

# Rejects `$#`, because the formatter turns "$#" into "$".
rule_no_dollar_hash() {
  report_pattern no_dollar_hash expand '\$#' 'use ${#}'

  return 0
}

# Rejects echo, which rewrites backslashes and swallows `-n`.
rule_no_echo() {
  report_pattern no_echo code '(^|[[:space:];&|(])echo([[:space:]]|$)' \
    'use print -r --'

  return 0
}

# Rejects the `function` keyword.
rule_no_function_keyword() {
  report_pattern no_function_keyword code \
    '(^|[[:space:];])function[[:space:]]' 'use name() {'

  return 0
}

# Rejects `#` after a bracket class, which needs extended_glob, kept off.
#
# - Without it, `[[:space:]]#` matches a literal `#`, so the pattern silently
#   fails. Subscripts such as `${a[1]#x}` are fine, so only classes count.
rule_no_glob_repeat_hash() {
  report_pattern no_glob_repeat_hash code \
    '(:\]|[[:alnum:]]-[[:alnum:]])\]#' \
    "this needs extended_glob; use a helper such as trim_line"

  return 0
}

# Rejects `grep -q` in a pipeline, which pipe_fail turns into a false failure.
rule_no_grep_q_in_pipeline() {
  local gap='[[:space:]]'
  local grep_command='(command[[:space:]]+)?([^[:space:]|]*/)?[ef]?grep'
  local quiet_flag='(-[a-zA-Z]*q|--quiet|--silent)'

  report_pattern no_grep_q_in_pipeline statement \
    "(^|[^|])\\|&?${gap}*${grep_command}${gap}+([^|]*${gap})?${quiet_flag}" \
    "grep stops reading early, and pipe_fail reports that as a failure"

  return 0
}

# Rejects `=~`.
rule_no_regex_match() {
  report_pattern no_regex_match code '=~' 'use a zsh pattern with =='

  return 0
}

# Rejects zsh's short forms of `if`, `for` and `while`.
rule_no_short_forms() {
  local gap='[[:space:]]'
  local loop_message="use for name in ...; do"

  report_pattern no_short_forms code \
    "^${gap}*(if|elif|while|until)${gap}.*[^;[:space:]]${gap}*\\{${gap}*\$" \
    "use the long form, with then or do"
  report_pattern no_short_forms code \
    "^${gap}*for${gap}+[A-Za-z_]+${gap}*\\(" "${loop_message}"
  report_pattern no_short_forms code \
    "^${gap}*for${gap}.*;${gap}*[^[:space:]]" "${loop_message}" \
    ";${gap}*do(${gap}|\$)|\\(\\("

  return 0
}

# Rejects `[ ]`.
rule_no_single_bracket() {
  report_pattern no_single_bracket code '(^|[[:space:];&|(])\[[[:space:]]' \
    'use [[ ]] or (( ))'

  return 0
}

# Requires `read -r`, as plain read removes backslashes.
#
# - It matches a `read` that is the command, up to the command's end, only when
#   none of its words is an option holding `r`.
rule_read_uses_r() {
  local gap='[[:space:]]'
  local word="([^-;&|[:space:]]|[<>]&)([^;&|[:space:]]|[<>]&)*"
  local option='-[^r;&|[:space:]]*'
  local command_end="${gap}*(\$|[;&|)])"

  set_command_position
  report_pattern read_uses_r code \
    "${COMMAND_POSITION}read(${gap}+(${word}|${option}))*${command_end}" \
    'use read -r'

  return 0
}

# Requires `cd` to be checked, as a failed one carries on in the wrong folder.
#
# - `cd -- ""` even succeeds and stays put, so a script needs to test the
#   result. Only a statement that starts with `cd` is unchecked.
rule_unchecked_cd() {
  report_pattern unchecked_cd statement \
    '(^|;|[[:space:]](then|do|else))[[:space:]]*cd([[:space:]]|$)' \
    'use if ! cd -- "${path}"; then'

  return 0
}

# Sets COMMAND_POSITION, a regex for what can come before a command's name.
#
# - It's a separator, or a keyword or precommand after one, and then any
#   options, assignments and redirects, so a name that's only an argument
#   doesn't match.
set_command_position() {
  local gap='[[:space:]]'
  local name='[A-Za-z_][A-Za-z0-9_]*(\[[^]]*\])?'
  local assignment="${name}\\+?=([^[:space:]'\"]|'[^']*'|\"[^\"]*\")*"
  local keyword='(then|do|else|if|elif|while|until|time|!)'
  local precommand='(builtin|command|exec|nocorrect|noglob)'
  local separator='(^|[;&(){`]|(^|[^>])\|)'
  local opener="(${separator}|${gap})(${keyword}|${precommand})${gap}"
  local start="(${separator}|${opener})"

  # `command -v` only looks a name up, so of its options just `-p` is here.
  local option="(--|-p|-[cl]+|-[cl]*a${gap}+[^;&|[:space:]]+)"
  local part="([^;&|<>()[:space:]'\"]|'[^']*'|\"[^\"]*\")"
  local redirect="[0-9]?[<>]+&?${gap}*${part}+"

  start+="${gap}*(${option}${gap}+)*"
  typeset -g COMMAND_POSITION="${start}((${assignment}|${redirect})${gap}+)*"

  return 0
}

# Writes the statement view without the names a command such as `command -v` or
# `whence` only looks up.
write_lookup_free_view() {
  local gap='[[:space:]]'
  local lookup="command(${gap}+-[a-zA-Z]+)*${gap}+-[a-zA-Z]*[vV][a-zA-Z]*"

  lookup="(^|[;&|(){\`]|${gap})(${lookup}|hash|type|whence|where|which)"

  if ! LC_ALL=C /usr/bin/sed -E \
    "s/${lookup}((${gap}+-[-a-zA-Z]+)*)${gap}+[^;&|()<>[:space:]]+/\\1\\2/g" \
    "${VIEW_DIR}/statement" > "${VIEW_DIR}/statement_commands"; then
    tool_error "could not build the command view"

    return 2
  fi

  return 0
}
