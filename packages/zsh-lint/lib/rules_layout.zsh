# Rules about how a file is laid out.

# Requires a blank line around each multi-line statement.
rule_blank_around_multiline() {
  local code_line
  local -i index

  for ((index = 2; index <= ${#CODE_LINES}; index++)); do
    code_line="${CODE_LINES[index]}"
    trim_line "${code_line}"

    if [[ ${TRIMMED_LINE} == (if|for|while|until|case)[[:space:]]* ]]; then
      if ! is_clear_above "${index}"; then
        report "${index}" blank_around_multiline "add a blank line above this"
      fi
    elif is_block_end "${TRIMMED_LINE}"; then
      # A blank line in a heredoc or an open quote would change the text.
      if ((${TEXT_LINES[index + 1]:-0})); then
        continue
      fi

      trim_line "${SOURCE_LINES[index + 1]:-}"

      if ! is_clear_below "${TRIMMED_LINE}"; then
        report "${index}" blank_around_multiline "add a blank line below this"
      fi
    fi
  done

  return 0
}

# Requires a blank line before a comment, unless it's first in its block.
rule_blank_before_comment() {
  local code_line
  local -i index

  for ((index = 2; index <= ${#SOURCE_LINES}; index++)); do
    code_line="${CODE_LINES[index]:-}"

    if [[ -n ${COMMENT_LINES[index]:-} && -z ${code_line// /} ]]; then
      if ! is_clear_above "${index}"; then
        report "${index}" blank_before_comment "add a blank line above this"
      fi
    fi
  done

  return 0
}

# Requires a blank line before `return`, unless it's first in its block.
#
# - The same padding ESLint's padding-line-between-statements gives `return`
#   in the owner's TypeScript repos.
rule_blank_before_return() {
  local -i index

  for ((index = 2; index <= ${#CODE_LINES}; index++)); do
    trim_line "${CODE_LINES[index]}"

    if [[ ${TRIMMED_LINE} == return || ${TRIMMED_LINE} == "return "* ]]; then
      if ! is_clear_above "${index}"; then
        report "${index}" blank_before_return "add a blank line above this"
      fi
    fi
  done

  return 0
}

# Limits a line a comment makes too long, which line_width leaves to this rule.
#
# - It's apart from line_width so a file can be exempt for its code's width and
#   still have its comments checked.
rule_comment_width() {
  local -i index

  for ((index = 1; index <= ${#SOURCE_LINES}; index++)); do
    if is_long_comment "${index}"; then
      report "${index}" comment_width \
        "${#SOURCE_LINES[index]} columns, over ${LINE_WIDTH_LIMIT}"
    fi
  done

  return 0
}

# Requires a comment directly above every function.
rule_doc_comment() {
  local -i index

  for ((index = 1; index <= ${#FUNCTION_STARTS}; index++)); do
    if ! is_comment_line "$((FUNCTION_STARTS[index] - 1))"; then
      report "${FUNCTION_STARTS[index]}" doc_comment \
        "${FUNCTION_NAMES[index]} needs a doc comment"
    fi
  done

  return 0
}

# Limits a file's length, or one file's own limit where the config sets it.
rule_file_limit() {
  local -i limit="${PER_FILE_LINE_LIMITS[${CURRENT_FILE}]:-${FILE_LINE_LIMIT}}"

  if ((${#SOURCE_LINES} > limit)); then
    report 1 file_limit "${#SOURCE_LINES} lines, over ${limit}"
  fi

  return 0
}

# Limits a function's length.
rule_function_limit() {
  local -i index line_count

  for ((index = 1; index <= ${#FUNCTION_STARTS}; index++)); do
    line_count=$((FUNCTION_ENDS[index] - FUNCTION_STARTS[index] + 1))

    if ((line_count > FUNCTION_LINE_LIMIT)); then
      report "${FUNCTION_STARTS[index]}" function_limit \
        "${line_count} lines, over ${FUNCTION_LINE_LIMIT}"
    fi
  done

  return 0
}

# Limits a line's width, but for the lines comment_width reports.
rule_line_width() {
  local -i index

  for ((index = 1; index <= ${#SOURCE_LINES}; index++)); do
    if ((${#SOURCE_LINES[index]} <= LINE_WIDTH_LIMIT)); then
      continue
    fi

    if ! is_long_comment "${index}"; then
      report "${index}" line_width \
        "${#SOURCE_LINES[index]} columns, over ${LINE_WIDTH_LIMIT}"
    fi
  done

  return 0
}

# Rejects `$0` in a function, where it's the function's name, not the script's.
#
# - A test runner once looked for its tests beside `${0:A:h}`, found none, and
#   reported success. Capture the path at the top level instead.
rule_no_argzero_in_function() {
  local -i index last_row row

  for ((index = 1; index <= ${#FUNCTION_STARTS}; index++)); do
    last_row="${FUNCTION_ENDS[index]:-0}"

    for ((row = FUNCTION_STARTS[index]; row <= last_row; row++)); do
      if [[ ${EXPAND_LINES[row]:-} == *'${0'* ]]; then
        report "${row}" no_argzero_in_function "capture it at the top level"
      fi
    done
  done

  return 0
}
