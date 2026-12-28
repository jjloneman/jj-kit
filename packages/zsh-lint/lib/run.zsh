# Runs the rules over the files found, and lists them.

# Reports whether every rule the config turns off exists.
are_rules_known() {
  local rule_name
  local -a known_rules
  local -i did_fail=0

  known_rules=("${(@f)$(list_rule_names)}")

  for rule_name in "${DISABLED_RULES[@]}"; do
    if ((${known_rules[(Ie)${rule_name}]} == 0)); then
      print -r -- "DISABLED_RULES names no such rule: ${rule_name}" >&2
      did_fail=1
    fi
  done

  return "${did_fail}"
}

# Leaves a mark when a command doesn't exist, for did_miss_command to read.
#
# - Zsh calls it by this name, in a process of its own, so only a file can tell
#   the linter. Without the mark, a mistyped helper in a rule that ends in
#   `return 0` would read as a pass.
command_not_found_handler() {
  print -r -- "command not found: ${1:-}" >&2

  if [[ -n ${VIEW_DIR} ]]; then
    print -r -- "${1:-}" >> "${VIEW_DIR}/missing"
  fi

  return 127
}

# Reports whether a command was missing since the last call, as a tool error.
did_miss_command() {
  if ((${#} != 1)); then
    print -r -- "did_miss_command needs the name of what ran" >&2

    return 2
  fi

  local mark_file="${VIEW_DIR:?}/missing"

  if [[ ! -s ${mark_file} ]]; then
    return 1
  fi

  tool_error "${(V)1} calls a command that doesn't exist"
  rm -f -- "${mark_file}"

  return 0
}

# Prints the rule functions whose names start with a prefix, sorted.
functions_with_prefix() {
  if ((${#} != 1)); then
    print -r -- "functions_with_prefix needs a prefix" >&2

    return 2
  fi

  local function_name

  for function_name in "${(@ok)functions}"; do
    if [[ ${function_name} == "${1}"* ]]; then
      print -r -- "${function_name}"
    fi
  done

  return 0
}

# Checks one file with every rule that isn't turned off.
lint_file() {
  if ((${#} != 1)); then
    print -r -- "lint_file needs a path" >&2

    return 2
  fi

  if ! load_views "${1}"; then
    return 2
  fi

  if ! collect_commands; then
    return 2
  fi

  set_file_class "${1}"
  run_rules rule_

  return 0
}

# Checks every file under the root, then the rules about the repo.
lint_root() {
  local target

  if ! require_files; then
    return 2
  fi

  for target in "${TARGETS[@]}"; do
    lint_file "${target}"
  done

  run_rules repo_rule_

  return 0
}

# Prints the files found, and fails where lint_root would for finding none.
list_root() {
  # With no names, print would still end its empty line.
  if ((${#TARGETS} > 0)); then
    print -rl -- "${(@V)TARGETS}"
  fi

  require_files

  return "$?"
}

# Prints every rule's name, sorted.
list_rule_names() {
  local -a rule_names

  rule_names=("${(@f)$(functions_with_prefix rule_)}")
  rule_names+=("${(@f)$(functions_with_prefix repo_rule_)}")
  rule_names=("${(@)rule_names#repo_}")
  print -rl -- "${(@o)rule_names#rule_}"

  return 0
}

# Prints every rule's name, marking the ones from the repo's own files.
list_rules() {
  local rule_name

  for rule_name in "${(@f)$(list_rule_names)}"; do
    if ((${+PACKAGE_FUNCTIONS[rule_${rule_name}]})); then
      print -r -- "${rule_name}"
    elif ((${+PACKAGE_FUNCTIONS[repo_rule_${rule_name}]})); then
      print -r -- "${rule_name}"
    else
      print -r -- "${rule_name} (local)"
    fi
  done

  return 0
}

# Prints any errors or findings, and returns the exit status for them.
report_totals() {
  if ((TOOL_ERROR_COUNT > 0)); then
    print -r -- "${TOOL_ERROR_COUNT} errors stopped lint checking" >&2

    return 2
  fi

  if ((FINDING_COUNT > 0)); then
    print -r -- "${FINDING_COUNT} findings" >&2

    return 1
  fi

  return 0
}

# Fails the run when there's nothing to check.
#
# - The config is a target too, and alone it means the globs found nothing.
require_files() {
  if ((${#${(@)TARGETS:#${CONFIG_NAME}}} == 0)); then
    tool_error "found no zsh files in ${ROOT_FOLDER}"

    return 2
  fi

  return 0
}

# Runs one rule, and fails the run when the rule itself failed.
#
# - A rule that already said why, through tool_error, isn't named twice.
run_rule() {
  if ((${#} != 1)); then
    print -r -- "run_rule needs a function" >&2

    return 2
  fi

  local -i error_count="${TOOL_ERROR_COUNT}" rule_status

  "${1}"
  rule_status="$?"

  if did_miss_command "${1}"; then
    return 2
  fi

  if ((rule_status != 0 && TOOL_ERROR_COUNT == error_count)); then
    tool_error "${1} failed with status ${rule_status}"

    return 2
  fi

  return 0
}

# Runs the rule functions with a prefix, but for the ones the config turns off.
run_rules() {
  if ((${#} != 1)); then
    print -r -- "run_rules needs a prefix" >&2

    return 2
  fi

  local rule_function

  for rule_function in "${(@f)$(functions_with_prefix "${1}")}"; do
    if ((${DISABLED_RULES[(Ie)${rule_function#"${1}"}]} == 0)); then
      run_rule "${rule_function}"
    fi
  done

  return 0
}
