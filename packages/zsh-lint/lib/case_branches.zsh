# How a `case` and its branches are written, for the rule that sorts them.

# Reports whether a pattern ends at the `)` that closes the `(` it opened with,
# given what follows that `)`.
#
# - A `|` goes on with the pattern, as no command starts with one.
ends_pattern() {
  if ((${#} != 1)); then
    print -r -- "ends_pattern needs the rest of the line" >&2

    return 2
  fi

  if [[ -n ${1} && ${1} != [[:space:]";"]* ]]; then
    return 1
  fi

  trim_line "${1}"
  [[ ${TRIMMED_LINE} != "|"* ]]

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

# Sets BRANCH_PATTERN to a branch's pattern, without the `(` it may open with.
#
# - The masked line shows where the pattern ends, at the first `)` that closes
#   nothing before it. Its columns are bytes, so both lines are read as bytes.
read_branch_pattern() {
  if ((${#} != 2)); then
    print -r -- "read_branch_pattern needs a line of code and its source" >&2

    return 2
  fi

  setopt local_options no_multibyte

  local lead="${1%%[^[:space:]]*}" pattern="${2%\)*}"
  local -i depth=0 index

  for ((index = ${#lead} + 1; index <= ${#1}; index++)); do
    if [[ ${1[index]} == "(" ]]; then
      depth+=1
    elif [[ ${1[index]} == ")" ]]; then
      depth+=-1

      if ((depth < 0)); then
        pattern="${2[1,index-1]}"
        break
      elif [[ ${depth} == 0 && ${1} == "${lead}("* ]]; then
        if ends_pattern "${1[index+1,-1]}"; then
          pattern="${2[${#lead}+2,index-1]}"
          break
        fi
      fi
    fi
  done

  # Read as bytes, the end of a letter such as `à` would be trimmed as a space.
  setopt multibyte
  trim_line "${pattern}"
  typeset -g BRANCH_PATTERN="${TRIMMED_LINE}"

  return 0
}
