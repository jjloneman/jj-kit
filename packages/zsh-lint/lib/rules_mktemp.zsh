# The rule that a `mktemp -d` has its status checked.

# Whether the file turns err_exit on, as read_err_exit left it.
typeset -gi HAS_ERR_EXIT=0

# What find_text_after read: the text after the hit's closing parenthesis.
typeset -g TEXT_AFTER=""

# Puts the text after the substitution the hit is in into TEXT_AFTER.
#
# - The parentheses are counted in the code, as one in a quote closes nothing,
#   and in bytes, as the column is.
#
# - It fails when the substitution doesn't close on this command line.
find_text_after() {
  setopt local_options no_multibyte

  local code="${COMMAND_CODES[HIT_INDEX]}"
  local expand="${COMMAND_EXPANDS[HIT_INDEX]}"
  local -i depth=1 position

  for ((position = HIT_COLUMN; position <= ${#code}; position++)); do
    case "${code[position]}" in
      \()
        depth=$((depth + 1))
        ;;
      \))
        depth=$((depth - 1))
        ;;
    esac

    if ((depth == 0)); then
      typeset -g TEXT_AFTER="${expand[position+1,-1]}"

      return 0
    fi
  done

  return 1
}

# Reports whether the hit's `mktemp -d` has a status nothing looks at.
#
# - A bare assignment keeps the status for what comes next to check. As an
#   argument, or in an option such as `--dir="$(...)"`, it's lost at once.
is_mktemp_unchecked() {
  local assigned head lead

  if [[ ${HIT_BEFORE} != *\$\( ]]; then
    return 1
  fi

  head="${${HIT_BEFORE%\$\(}%\"}"
  assigned="${head##*[[:space:]\;\(]}"
  trim_line "${head%"${assigned}"}"
  lead="${TRIMMED_LINE}"

  if [[ ${assigned} == --*= ]]; then
    return 0
  elif [[ -z ${assigned} ]]; then
    # After an opener, its output is a command or an array's items instead.
    [[ -n ${lead} && ${lead} != *[\;\(\{\&\|\!] ]]

    return "$?"
  elif [[ ${assigned} != [A-Za-z_]*= ]]; then
    return 1
  fi

  if [[ -n ${lead} && ${lead} != *[\;\(\)\{\&\|] &&
    ${lead} != (|*[[:space:]\;])(then|do|else) ]]; then
    return 1
  fi

  is_status_dropped "${${assigned%=}%+}"

  return "$?"
}

# Reports whether what comes next checks an assignment's status or its value.
#
# - A `}` or `)` ends the function or subshell, whose status it then becomes.
is_status_check() {
  if ((${#} != 2)); then
    print -r -- "is_status_check needs a text and a name" >&2

    return 2
  fi

  # A name ends here, so `${status_text}` isn't `${status}`.
  local text="${1} "

  if [[ ${text} == *(\$|\$\{)(\?|pipestatus|status[^A-Za-z0-9_])* ]]; then
    return 0
  elif [[ ${1} == return || ${1} == \)* || ${1} == \}* ]]; then
    return 0
  elif [[ ${1} == *"{${2}:?"* ]]; then
    return 0
  elif [[ ${1} != (if|while|until|case|\[\[|\(\()* ]]; then
    return 1
  fi

  [[ ${text} == *(\$|\$\{|\$\{\#)"${2}"[^A-Za-z0-9_]* ]]

  return "$?"
}

# Reports whether nothing after an assignment to a name checks its status.
is_status_dropped() {
  if ((${#} != 1)); then
    print -r -- "is_status_dropped needs a name" >&2

    return 2
  fi

  local -i index

  if ! find_text_after; then
    return 1
  fi

  # What's left of the assigned word, such as `/sub"`, isn't a check.
  trim_line "${TEXT_AFTER#"${TEXT_AFTER%%[[:space:];&|\)\}]*}"}"

  # A command the assignment is in front of gives its own status instead.
  if [[ ${TRIMMED_LINE} == [A-Za-z_./\"\$]* ]]; then
    return 0
  elif [[ -n ${TRIMMED_LINE} && ${TRIMMED_LINE} != \;* ]]; then
    return 1
  fi

  trim_line "${TRIMMED_LINE#;}"

  for ((index = HIT_INDEX + 1; index <= ${#COMMAND_CODES}; index++)); do
    if [[ -n ${TRIMMED_LINE} ]]; then
      break
    fi

    trim_line "${COMMAND_EXPANDS[index]}"
  done

  if is_status_check "${TRIMMED_LINE}" "${1}"; then
    return 1
  fi

  return 0
}

# Reports whether the `mktemp` in COMMAND_WORDS has `-d`.
makes_folder() {
  local word

  for word in "${(@)COMMAND_WORDS[2,-1]}"; do
    if [[ ${word} == --directory ]]; then
      return 0
    elif [[ ${word} == -[^-]* && ${word%%[pt]*} == *d* ]]; then
      return 0
    fi
  done

  return 1
}

# Sets HAS_ERR_EXIT to whether the file turns err_exit on for the whole script.
#
# - `setopt ERR_EXIT`, `set -e` and `set -o errexit` all do.
read_err_exit() {
  local command_name hit

  typeset -gi HAS_ERR_EXIT=0

  for command_name in set setopt; do
    if ! find_commands "${command_name}"; then
      return 2
    fi

    for hit in "${COMMAND_HITS[@]}"; do
      read_hit "${hit}" expand

      if sets_err_exit; then
        typeset -gi HAS_ERR_EXIT=1
      fi
    done
  done

  return 0
}

# Requires a check on the status of `mktemp -d`, whose failure otherwise leaves
# an empty path.
#
# - A declaration is no_assign_on_declare's, and a missing template is
#   mktemp_has_template's.
#
# - Under err_exit a failed assignment stops the script, which is a check.
rule_mktemp_is_checked() {
  local hit line_number
  local -a unchecked_lines=()

  if ! find_commands mktemp; then
    return 2
  fi

  for hit in "${COMMAND_HITS[@]}"; do
    read_hit "${hit}" expand

    if ! makes_folder; then
      continue
    fi

    if is_mktemp_unchecked; then
      unchecked_lines+=("${COMMAND_LINES[HIT_INDEX]}")
    fi
  done

  # Most files have none, and looking for err_exit takes a while.
  if ((${#unchecked_lines} == 0)); then
    return 0
  fi

  if ! read_err_exit; then
    return 2
  fi

  if ((HAS_ERR_EXIT)); then
    return 0
  fi

  for line_number in "${unchecked_lines[@]}"; do
    report "${line_number}" mktemp_is_checked \
      "check that it worked, or a failure leaves the path empty"
  done

  return 0
}

# Reports whether the `set` or `setopt` in COMMAND_WORDS turns err_exit on.
#
# - With local_options it holds for one function alone, so that doesn't count,
#   and neither does an option after a `+`, which turns it off.
sets_err_exit() {
  local option_name word
  local -i has_err_exit=0

  for word in "${(@)COMMAND_WORDS[2,-1]}"; do
    # Zsh ignores case and underscores in an option's name.
    option_name="${${(L)word}//_/}"

    if [[ ${word} == -- ]]; then
      break
    elif [[ ${option_name} == localoptions || ${word} == +* ]]; then
      return 1
    elif [[ ${option_name} == errexit ]]; then
      has_err_exit=1
    elif [[ ${word} == -[^-]* && ${word} == *e* ]]; then
      has_err_exit=1
    fi
  done

  ((has_err_exit))

  return "$?"
}
