# Reports what the rules find, and counts it. scan.zsh sources this.

# Holds one row per exemption, its fields joined by `\x1f`: the file, `rules` or
# `except`, the rule names, the first and last line, and the issue.
typeset -ga EXEMPTIONS=()

typeset -gi FINDING_COUNT=0
typeset -gi TOOL_ERROR_COUNT=0

# Reports whether an exemption covers a rule's finding on a line.
#
# - None covers the `exemption` rule, or a bad one could hide itself.
is_exempted() {
  if ((${#} != 2)); then
    print -r -- "is_exempted needs a rule and a line" >&2

    return 2
  fi

  local -a fields rule_names
  local exemption
  local -i is_named

  if [[ ${1} == exemption ]]; then
    return 1
  fi

  for exemption in "${EXEMPTIONS[@]}"; do
    fields=("${(@ps:\x1f:)exemption}")

    if [[ ${fields[1]} != "${CURRENT_FILE}" ]]; then
      continue
    fi

    if [[ -n ${fields[4]} ]]; then
      if ((${2} < fields[4] || ${2} > fields[5])); then
        continue
      fi
    fi

    rule_names=("${(@s:,:)fields[3]}")
    is_named=$((${rule_names[(Ie)${1}]} > 0))

    if [[ ${fields[2]} == rules && ${is_named} == 1 ]]; then
      return 0
    elif [[ ${fields[2]} == except && ${is_named} == 0 ]]; then
      return 0
    fi
  done

  return 1
}

# Prints one finding and counts it, unless an exemption covers it.
#
# - The path is printed with (V), so a newline in it can't split the line.
report() {
  if ((${#} != 3)); then
    print -r -- "report needs a line, a rule and a message" >&2

    return 2
  fi

  if is_exempted "${2}" "${1}"; then
    return 0
  fi

  print -r -- "${(V)CURRENT_FILE}:${1}: ${2}: ${3}"
  typeset -gi FINDING_COUNT=$((FINDING_COUNT + 1))

  return 0
}

# Reports each `line:text` match, mapping a statement or a command line back
# to its first line.
report_matches() {
  if ((${#} != 4)); then
    print -r -- "report_matches needs a rule, view, message and matches" >&2

    return 2
  fi

  local line_number match

  for match in "${(@f)4}"; do
    if [[ -z ${match} ]]; then
      continue
    fi

    line_number="${match%%:*}"

    if [[ ${2} == statement* ]]; then
      line_number="${STATEMENT_LINES[line_number]}"
    elif [[ ${2} == command ]]; then
      line_number="${COMMAND_LINES[line_number]}"
    fi

    report "${line_number}" "${1}" "${3}"
  done

  return 0
}

# Reports every line of a view that matches a regex.
#
# - The optional fifth argument is a regex that clears a matching line.
report_pattern() {
  if ((${#} < 4 || ${#} > 5)); then
    print -r -- "report_pattern needs a rule, view, regex and message" >&2

    return 2
  fi

  local rule_name="${1}" view_name="${2}" regex="${3}" message="${4}"
  local exclude="${5:-^$}" matches
  local -i search_status

  # Two steps, as pipe_fail would let the second grep's 1 hide the first's 2.
  matches="$(/usr/bin/grep -nE -- "${regex}" "${VIEW_DIR}/${view_name}")"
  search_status="$?"

  if ((search_status > 1)); then
    tool_error "grep failed for ${rule_name}"

    return 2
  fi

  if [[ -z ${matches} ]]; then
    return 0
  fi

  matches="$(print -r -- "${matches}" | /usr/bin/grep -vE -- "${exclude}")"
  search_status="$?"

  if ((search_status > 1)); then
    tool_error "the exclude grep failed for ${rule_name}"

    return 2
  fi

  report_matches "${rule_name}" "${view_name}" "${message}" "${matches}"

  return 0
}

# Prints an error from the tool itself, which fails the run however clean.
tool_error() {
  print -r -- "lint error: ${1:-unknown}" >&2
  typeset -gi TOOL_ERROR_COUNT=$((TOOL_ERROR_COUNT + 1))

  return 0
}
