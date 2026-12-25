# Loads a repo's own rule files into the linter, and checks what they did.

# The functions the linter had before any local rule file, name to body.
typeset -gA PACKAGE_FUNCTIONS=()

# Fails unless every function a rule file defines arrived, and no other changed.
#
# - A `return` or a failed line ends a sourced file early, which would leave
#   its later rules out without a word.
check_local_rule_file() {
  if ((${#} != 1)); then
    print -r -- "check_local_rule_file needs a path" >&2

    return 2
  fi

  local function_name package_body

  if ! load_views "${1}"; then
    return 2
  fi

  for function_name in "${FUNCTION_NAMES[@]}"; do
    if ((${+functions[${function_name}]} == 0)); then
      print -r -- "${1} stopped before defining ${function_name}" >&2

      return 2
    fi
  done

  for function_name in "${(@k)PACKAGE_FUNCTIONS}"; do
    package_body="${PACKAGE_FUNCTIONS[${function_name}]}"

    if [[ ${functions[${function_name}]:-} != "${package_body}" ]]; then
      print -r -- "${1} redefines ${function_name}, the linter's own" >&2

      return 2
    fi
  done

  return 0
}

# Sources one local rule file, and puts back what it may have changed.
#
# - It runs in the linter's own shell, so its rules can read the views. An
#   `exit` in it ends the run with status 2, through finish_run.
load_local_rule_file() {
  if ((${#} != 1)); then
    print -r -- "load_local_rule_file needs a path" >&2

    return 2
  fi

  local root_folder="${PWD}"
  local -i source_status

  if [[ ! -f ${1} ]]; then
    print -r -- "no such local rule file: ${1}" >&2

    return 2
  fi

  source "./${1#./}"
  source_status="$?"
  set_lint_options
  set_lint_traps

  if ! cd -- "${root_folder}"; then
    return 2
  fi

  if did_miss_command "${1}"; then
    return 2
  fi

  if ((source_status != 0)); then
    print -r -- "${1} failed with status ${source_status}" >&2

    return 2
  fi

  check_local_rule_file "${1}"

  return "$?"
}

# Loads every local rule file the config names.
load_local_rules() {
  local function_name rule_file

  for function_name in "${(@k)functions}"; do
    PACKAGE_FUNCTIONS[${function_name}]="${functions[${function_name}]}"
  done

  for rule_file in "${LOCAL_RULE_FILES[@]}"; do
    if ! load_local_rule_file "${rule_file}"; then
      return 2
    fi
  done

  return 0
}
