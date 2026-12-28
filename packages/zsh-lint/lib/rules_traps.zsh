# The rule that a cleanup trap runs when a signal stops the script.

# The line of each EXIT trap that does something, and the signals whose traps
# stop the script or ignore them, as HUP, INT or TERM.
typeset -ga EXIT_TRAP_LINES TRAPPED_SIGNALS

# Adds what one trap does to EXIT_TRAP_LINES and TRAPPED_SIGNALS.
#
# - An ignored signal, `trap ''`, can't stop the script, so it's covered.
#
# - A name in a variable could be any signal, so it covers them all.
add_trap() {
  if ((${#} < 3)); then
    print -r -- "add_trap needs a line, an action and signals" >&2

    return 2
  fi

  local action="${2}" line_number="${1}" signal_name
  local -i does_nothing=0 is_covered=0

  shift 2

  if [[ ${action} == (\'\'|\"\") ]]; then
    does_nothing=1
    is_covered=1
  elif does_action_stop "${action}"; then
    is_covered=1
  fi

  for signal_name in "$@"; do
    if [[ ${signal_name} == (0|EXIT|SIGEXIT) ]]; then
      if ((does_nothing == 0)); then
        typeset -ga EXIT_TRAP_LINES=("${EXIT_TRAP_LINES[@]}" "${line_number}")
      fi
    elif ((is_covered)); then
      add_trapped_signal "${signal_name}"
    fi
  done

  return 0
}

# Adds the signal a word names, by its name or its number.
add_trapped_signal() {
  if ((${#} != 1)); then
    print -r -- "add_trapped_signal needs a signal" >&2

    return 2
  fi

  local -a names

  case "${1}" in
    *\$*)
      names=(HUP INT TERM)
      ;;
    1)
      names=(HUP)
      ;;
    15)
      names=(TERM)
      ;;
    2)
      names=(INT)
      ;;
    *)
      names=("${1#SIG}")
      ;;
  esac

  typeset -ga TRAPPED_SIGNALS=("${TRAPPED_SIGNALS[@]}" "${names[@]}")

  return 0
}

# Fills EXIT_TRAP_LINES and TRAPPED_SIGNALS from the file's trap commands and
# its functions named after a trap, such as TRAPINT.
collect_traps() {
  local function_name hit
  local -a words
  local -i index=0

  typeset -ga EXIT_TRAP_LINES=() TRAPPED_SIGNALS=()

  if ! find_commands trap; then
    return 2
  fi

  for hit in "${COMMAND_HITS[@]}"; do
    read_hit "${hit}" source
    words=("${(@)COMMAND_WORDS[2,-1]}")

    if [[ ${words[1]:-} == -- ]]; then
      words=("${(@)words[2,-1]}")
    fi

    # `trap - INT` puts a signal back, and `trap INT` does too.
    if [[ ${#words} -ge 2 && ${words[1]} != - ]]; then
      add_trap "${COMMAND_LINES[HIT_INDEX]}" "${words[@]}"
    fi
  done

  for function_name in "${FUNCTION_NAMES[@]}"; do
    index=$((index + 1))

    if [[ ${function_name} == TRAP(EXIT|HUP|INT|TERM) ]]; then
      add_trap "${FUNCTION_STARTS[index]}" "${function_name}" \
        "${function_name#TRAP}"
    fi
  done

  return 0
}

# Reports whether a trap's action ends the script, itself or through one of the
# file's own functions.
does_action_stop() {
  if ((${#} != 1)); then
    print -r -- "does_action_stop needs an action" >&2

    return 2
  fi

  local -a body
  local word
  local -i index last_line

  if has_stop "${1}"; then
    return 0
  fi

  for word in ${=1//[^A-Za-z0-9_-]/ }; do
    index="${FUNCTION_NAMES[(Ie)${word}]}"

    if ((index == 0)); then
      continue
    fi

    last_line="${FUNCTION_ENDS[index]:--1}"
    body=("${(@)EXPAND_LINES[FUNCTION_STARTS[index],last_line]}")

    if has_stop "${(F)body}" "${word}"; then
      return 0
    elif [[ ${1} == "${word}" && ${word} == TRAP* ]]; then
      # A trap's own function may call another that exits. Taking its name out
      # keeps this to one function further.
      does_action_stop "${${(F)body}//${word}/}"

      return "$?"
    fi
  done

  return 1
}

# Reports whether a text, the body of a function when it's named, holds an
# `exit`, a `kill` of the script itself or a `return` that stops it.
#
# - Zsh always stops for a `return` that isn't 0 in a function named after a
#   trap, such as TRAPINT. In a trap's action, a signal that arrives inside a
#   function only leaves that function, so it doesn't count there.
has_stop() {
  if ((${#} != 1 && ${#} != 2)); then
    print -r -- "has_stop needs a text and maybe a function" >&2

    return 2
  fi

  local command_name="" newline=$'\n' previous_word="" spaced word

  # A `}` ends a command only after a space. One that ends a `${...}` stays a
  # word of its own.
  spaced="${${1//${newline}/ ; }//[\;\&\|]/ ; }"
  spaced="${${spaced// \}/ ; }//\}/ \} }"
  spaced="${spaced//[^A-Za-z0-9_;=\$\?\}-]/ }"

  for word in ${=spaced}; do
    if [[ ${word} == exit ]]; then
      return 0
    elif [[ ${word} == (kill|\;) ]]; then
      command_name="${word}"
    elif [[ ${command_name} == kill && ${word} == (0|*\$\$|sysparams) ]]; then
      return 0
    elif [[ ${previous_word}:${2:-} == return:TRAP* &&
      ${word} != (0|\}) ]]; then
      return 0
    fi

    previous_word="${word}"
  done

  return 1
}

# Requires HUP, INT and TERM traps that stop the script beside an EXIT trap, as
# zsh skips it when INT or TERM ends the script.
#
# - QUIT isn't asked for, as zsh always ignores it.
rule_exit_trap_covers_signals() {
  local line_number
  local -a missing_signals=(HUP INT TERM)

  if ! collect_traps; then
    return 2
  fi

  missing_signals=("${(@)missing_signals:|TRAPPED_SIGNALS}")

  if [[ -z ${missing_signals[*]} ]]; then
    return 0
  fi

  for line_number in "${EXIT_TRAP_LINES[@]}"; do
    report "${line_number}" exit_trap_covers_signals \
      "a signal can skip this; add traps that exit for ${missing_signals[*]}"
  done

  return 0
}
