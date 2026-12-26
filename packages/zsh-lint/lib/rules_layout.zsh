# Rules about how a file is laid out.

# Reports whether the line before a statement lets it skip a blank line.
#
# - A comment belongs to what follows it, and the first statement in a block
#   needs no blank line.
is_clear_above() {
  if ((${#} != 1)); then
    print -r -- "is_clear_above needs a line number" >&2

    return 2
  fi

  local -i above=$((${1} - 1))

  if [[ -z ${SOURCE_LINES[above]} || -n ${COMMENT_LINES[above]:-} ]]; then
    return 0
  fi

  trim_line "${CODE_LINES[above]:-}"

  case "${TRIMMED_LINE}" in
    ")" | ")"\" | *"))")
      return 1
      ;;
    *"(" | *" do" | *" in" | *" then" | *"{" | do | else | then)
      return 0
      ;;
    *")")
      if [[ ${TRIMMED_LINE} != *([=]|'$(')* ]]; then
        return 0
      fi

      return 1
      ;;
    *)
      return 1
      ;;
  esac
}

# Reports whether the line after a statement lets it skip a blank line.
is_clear_below() {
  if ((${#} != 1)); then
    print -r -- "is_clear_below needs a line" >&2

    return 2
  fi

  # The first word only, so `file=1` doesn't read as `fi`. It ends at a `)` or
  # `;` too, as in `done)"`, which leaves nothing of a line such as `;;` or `)`.
  case "${1%%[[:space:]\)\;]*}" in
    "" | done | elif | else | esac | fi | "}")
      return 0
      ;;
    *)
      return 1
      ;;
  esac
}

# Reports whether a line is too long because of its comment.
#
# - A comment that starts past the limit is left to line_width, as the code
#   before it is what's long.
is_long_comment() {
  if ((${#} != 1)); then
    print -r -- "is_long_comment needs a line number" >&2

    return 2
  fi

  local comment_text="${COMMENT_LINES[${1}]:-}"
  local -i line_length="${#SOURCE_LINES[${1}]}"

  if [[ -z ${comment_text// /} ]]; then
    return 1
  fi

  # The comment view holds only the comment, which ends the line.
  if ((line_length - ${#comment_text} >= LINE_WIDTH_LIMIT)); then
    return 1
  fi

  if ((line_length > LINE_WIDTH_LIMIT)); then
    return 0
  fi

  return 1
}

# Requires a blank line around each multi-line statement.
rule_blank_around_multiline() {
  local code_line below
  local -i index

  for ((index = 2; index <= ${#CODE_LINES}; index++)); do
    code_line="${CODE_LINES[index]}"
    below="${SOURCE_LINES[index + 1]:-}"
    trim_line "${code_line}"

    if [[ ${TRIMMED_LINE} == (if|for|while|until|case)[[:space:]]* ]]; then
      if ! is_clear_above "${index}"; then
        report "${index}" blank_around_multiline "add a blank line above this"
      fi
    elif [[ ${TRIMMED_LINE} == (fi|done|esac|\}) ]]; then
      trim_line "${below}"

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
    if [[ -z ${COMMENT_LINES[FUNCTION_STARTS[index] - 1]:-} ]]; then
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
