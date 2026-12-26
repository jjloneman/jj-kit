# Rules that keep declarations in the order the config's sort settings give.
#
# - A `# Order:` comment directly above an item says why it's out of order,
#   and lint accepts it.

# Reports a `case` branch that's out of order, or follows the catch-all.
check_branch_order() {
  if ((${#} != 3)); then
    print -r -- "check_branch_order needs a line and two patterns" >&2

    return 2
  fi

  local -i index="${1}"
  local branch="${2}" previous="${3}"

  if [[ ${previous} == "*" ]]; then
    report "${index}" sorted_case_branches "the catch-all must be last"

    return 0
  fi

  if [[ ${branch} == "*" || -z ${previous} ]]; then
    return 0
  fi

  if is_before "${previous}" "${branch}"; then
    return 0
  fi

  if ! has_order_comment "${index}"; then
    report "${index}" sorted_case_branches \
      "${branch} belongs before ${previous}"
  fi

  return 0
}

# Reports whether the line above carries an `# Order:` comment.
has_order_comment() {
  if ((${#} != 1)); then
    print -r -- "has_order_comment needs a line number" >&2

    return 2
  fi

  if [[ ${COMMENT_LINES[${1} - 1]:-} == *"# Order:"* ]]; then
    return 0
  fi

  return 1
}

# Reports whether one name sorts before another, by the config's settings.
#
# - LC_COLLATE, set from SORT_LOCALE, decides the order.
is_before() {
  if ((${#} != 2)); then
    print -r -- "is_before needs two names" >&2

    return 2
  fi

  if ((SORT_IGNORES_CASE)); then
    [[ ${(L)1} < ${(L)2} ]]

    return "$?"
  fi

  [[ ${1} < ${2} ]]

  return "$?"
}

# Reports whether a line of code holds a whole `case`, given its source too.
#
# - Only zsh can tell the `esac` that ends it from an argument or a pattern, so
#   this has `zsh -n`, which runs nothing, read the source up to each one.
#
# - The masked line only shows that a `case` starts there, as its blanks for an
#   escape such as `\*` aren't valid zsh.
is_one_line_case() {
  if ((${#} != 2)); then
    print -r -- "is_one_line_case needs a line of code and its source" >&2

    return 2
  fi

  if [[ ${1} != case[[:space:]]* ]]; then
    return 1
  fi

  local case_text="" rest="${2}"

  while [[ ${rest} == *esac* ]]; do
    case_text+="${rest%%esac*}esac"
    rest="${rest#*esac}"

    # A name such as `esac_count` isn't the word that ends it.
    if [[ -z ${rest} || ${rest} == [[:space:]";&|)<>}\`"]* ]]; then
      if /bin/zsh -d -f -n -c "${case_text}" 2> /dev/null; then
        return 0
      fi
    fi
  done

  return 1
}

# Checks that `case` branches are sorted, with the catch-all last.
rule_sorted_case_branches() {
  local -a previous_patterns=()
  local branch_pattern code_line
  local -i index=0 expects_branch=0

  for code_line in "${CODE_LINES[@]}"; do
    index=$((index + 1))
    trim_line "${code_line}"
    code_line="${TRIMMED_LINE}"

    if is_one_line_case "${code_line}" "${SOURCE_LINES[index]}"; then
      expects_branch=0
    elif [[ ${code_line} == case[[:space:]]* ]]; then
      previous_patterns+=("")

      # A first branch on the `case` line is fine, and just isn't compared.
      expects_branch=0

      if [[ ${code_line} == *[[:space:]]in ]]; then
        expects_branch=1
      fi
    elif [[ ${code_line} == esac(|[^[:alnum:]_]*) ]]; then
      previous_patterns=("${(@)previous_patterns[1,-2]}")
      expects_branch=0
    elif [[ ${expects_branch} == 1 && -n ${code_line} ]]; then
      trim_line "${SOURCE_LINES[index]}"
      branch_pattern="${TRIMMED_LINE%\)*}"
      check_branch_order "${index}" "${branch_pattern}" \
        "${previous_patterns[-1]}"
      previous_patterns[-1]="${branch_pattern}"
      expects_branch=0
    fi

    if [[ ${code_line} == *\;\; && ${#previous_patterns} -gt 0 ]]; then
      expects_branch=1
    fi
  done

  return 0
}

# Checks that consecutive `typeset -g...r` constants are sorted.
rule_sorted_constants() {
  local -a words
  local code_line constant_name previous_name=""
  local -i index=0

  for code_line in "${CODE_LINES[@]}"; do
    index=$((index + 1))
    words=(${=code_line})

    if [[ ${words[1]:-} != typeset || ${words[2]:-} != -g*r* ]]; then
      if ((${#words} > 0)); then
        previous_name=""
      fi

      continue
    fi

    # The name comes after any flags and numbers, or on the next line after `\`.
    words=("${(@)words[3,-1]:#(-*|[0-9]*|\\)}")
    constant_name="${${words[1]:-}%%=*}"

    if [[ -z ${constant_name} ]]; then
      previous_name=""
      continue
    fi

    if [[ -n ${previous_name} ]]; then
      if is_before "${constant_name}" "${previous_name}"; then
        if ! has_order_comment "${index}"; then
          report "${index}" sorted_constants \
            "${constant_name} belongs before ${previous_name}"
        fi
      fi
    fi

    previous_name="${constant_name}"
  done

  return 0
}

# Checks that functions are sorted, with `main` last.
rule_sorted_functions() {
  local function_name previous_name=""
  local -i index

  for ((index = 1; index <= ${#FUNCTION_NAMES}; index++)); do
    function_name="${FUNCTION_NAMES[index]}"

    if [[ ${previous_name} == main ]]; then
      report "${FUNCTION_STARTS[index]}" sorted_functions "main must be last"
    elif [[ ${function_name} != main && -n ${previous_name} ]]; then
      if is_before "${function_name}" "${previous_name}"; then
        if ! has_order_comment "${FUNCTION_STARTS[index]}"; then
          report "${FUNCTION_STARTS[index]}" sorted_functions \
            "${function_name} belongs before ${previous_name}"
        fi
      fi
    fi

    previous_name="${function_name}"
  done

  return 0
}

# Checks that a run of consecutive `source` lines is sorted by path.
#
# - The same order perfectionist gives imports in the TypeScript repos. Where
#   one file needs another loaded first, an `# Order:` comment says so.
rule_sorted_source_lines() {
  local comment_text previous_path="" source_path
  local -i index

  for ((index = 1; index <= ${#CODE_LINES}; index++)); do
    trim_line "${CODE_LINES[index]}"

    comment_text="${COMMENT_LINES[index]:-}"

    # A comment between two source lines keeps the run going.
    if [[ -z ${TRIMMED_LINE} && -n ${comment_text// /} ]]; then
      continue
    fi

    if [[ ${TRIMMED_LINE} != "source "* ]]; then
      previous_path=""
      continue
    fi

    source_path="${SOURCE_LINES[index]#*source }"

    if is_before "${source_path}" "${previous_path}"; then
      if ! has_order_comment "${index}"; then
        report "${index}" sorted_source_lines "sort this source above the last"
      fi
    fi

    previous_path="${source_path}"
  done

  return 0
}
