# What a line is, and what the lines around it allow, for the layout rules.

# Reports whether a trimmed line ends a block, and the statement it's part of.
#
# - A redirect or a pipe may follow, as in `done < file`, but not a branch's
#   `;;`, another block or a continued line.
is_block_end() {
  if ((${#} != 1)); then
    print -r -- "is_block_end needs a line" >&2

    return 2
  fi

  if [[ ${1} != (fi|done|esac|\})(|[[:space:]]*) ]]; then
    return 1
  fi

  case "${1}" in
    *" do" | *" in" | *" then" | *"&&" | *"(" | *";&" | *";;")
      return 1
      ;;
    *"\\" | *"{" | *"|" | *"|&")
      return 1
      ;;
    *)
      return 0
      ;;
  esac
}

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

  if [[ -z ${SOURCE_LINES[above]} ]]; then
    return 0
  fi

  if is_comment_line "${above}"; then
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

# Reports whether a line holds a comment and no code.
is_comment_line() {
  if ((${#} != 1)); then
    print -r -- "is_comment_line needs a line number" >&2

    return 2
  fi

  if [[ -z ${COMMENT_LINES[${1}]:-} ]]; then
    return 1
  fi

  [[ ${CODE_LINES[${1}]:-} != *[^[:space:]]* ]]

  return "$?"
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
