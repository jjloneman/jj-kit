# Rules that read what a line declares or names.

# Lists the names a function must not declare, read from zsh itself.
typeset -ga SPECIAL_NAMES

# The keyword that declared each of DECLARED_NAMES.
typeset -ga DECLARING_KEYWORDS

# Fills SPECIAL_NAMES from the type zsh gives each of its parameters.
#
# - Zsh leaves LANG, LC_*, TERM, TERMINFO and TERMINFO_DIRS out of its list
#   until they're set, so reading this shell's would pass a commit in a hook and
#   fail it in a terminal.
#
# - A zsh started with no environment never lists them, which leaves
#   `local LC_ALL=C`, the way to set a locale for one function, alone.
collect_special_names() {
  local names
  local script='zmodload zsh/parameter zsh/system
    print -rl -- "${(@ok)parameters[(R)*special*]}"'

  if ! names="$(env -i /bin/zsh -d -f -c "${script}")"; then
    print -r -- "could not list zsh's special parameters" >&2

    return 2
  fi

  typeset -ga SPECIAL_NAMES=("${(@f)names}")

  return 0
}

# Reports whether a word starts a declaration, given the word before it.
is_declaring_keyword() {
  if ((${#} != 2)); then
    print -r -- "is_declaring_keyword needs two words" >&2

    return 2
  fi

  # A word ending in `=` is an assignment for the command, as in `IFS= read`,
  # and a `)` ends a case branch's pattern.
  case "${2}" in
    "!" | ")" | *= | ";" | do | elif | else) ;;

    if | then | until | while | "{" | "|") ;;
    *)
      return 1
      ;;
  esac

  case "${1}" in
    declare | export | float | for | integer)
      return 0
      ;;
    local | private | "read" | readonly | typeset)
      return 0
      ;;
    *)
      return 1
      ;;
  esac
}

# Reports whether a declaration means zsh's own parameter, not a new variable.
#
# - `export PATH=…` sets the one zsh has, and `local IFS=…` is how a function
#   changes it for itself.
is_meant_special() {
  if ((${#} != 2)); then
    print -r -- "is_meant_special needs a keyword and a name" >&2

    return 2
  fi

  if [[ ${1} == export || "${1} ${2}" == "local IFS" ]]; then
    return 0
  fi

  return 1
}

# Reports whether a word is the value of the `read` option before it.
#
# - `-d` and `-u` always take the next word, but `-t` and `-k` only a number, so
#   `read -t key` reads into `key`.
#
# - An option's value can follow in the same word, as in `-u0` or `-du`.
is_read_value() {
  if ((${#} != 3)); then
    print -r -- "is_read_value needs a keyword, an option and a word" >&2

    return 2
  fi

  if [[ ${1} != "read" || ${2} != -* || ${2%?} == *[du]* ]]; then
    return 1
  fi

  if [[ ${2} == *[du] ]]; then
    return 0
  fi

  [[ ${2} == *[kt] && ${3} == [0-9.]* ]]

  return "$?"
}

# Reports whether a setopt word names a real option, with or without `no`.
is_real_option() {
  if ((${#} != 1)); then
    print -r -- "is_real_option needs a word" >&2

    return 2
  fi

  local normalized="${(L)1//_/}"

  if [[ -n ${options[${normalized}]:-} ]]; then
    return 0
  fi

  if [[ -n ${options[${normalized#no}]:-} ]]; then
    return 0
  fi

  return 1
}

# Collects the names declared on a line of code into DECLARED_NAMES, and the
# keyword before each into DECLARING_KEYWORDS.
#
# - A keyword only counts as the first word of a command, so a test that
#   mentions `typeset` declares nothing.
#
# - A list after an empty one comes as `name=(`, its items and `)`, so the items
#   are skipped.
read_declared_names() {
  if ((${#} != 1)); then
    print -r -- "read_declared_names needs a line" >&2

    return 2
  fi

  local keyword="" previous_word=";" word
  local -i is_declaring=0 is_in_list=0

  typeset -ga DECLARED_NAMES=() DECLARING_KEYWORDS=()

  # (z) splits the line the way the shell would.
  for word in "${(@z)1}"; do
    if ((is_in_list)); then
      if [[ ${word} == ")" ]]; then
        is_in_list=0
      fi
    elif is_read_value "${keyword}" "${previous_word}" "${word}"; then
      : # It names nothing.
    elif is_declaring_keyword "${word}" "${previous_word}"; then
      is_declaring=1
      keyword="${word}"
    elif [[ ${word} == (in|\;*|\&\&|\|\||\||\<*|\>*) ]]; then
      is_declaring=0
    elif [[ ${is_declaring} == 1 && ${word} != -* ]]; then
      typeset -ga DECLARED_NAMES=("${DECLARED_NAMES[@]}" "${word%%=*}")
      typeset -ga DECLARING_KEYWORDS=("${DECLARING_KEYWORDS[@]}" "${keyword}")

      if [[ ${word} == *"=(" ]]; then
        is_in_list=1
      fi
    fi

    previous_word="${word}"
  done

  return 0
}

# Reports a name that says nothing about its value.
report_vague_name() {
  if ((${#} != 2)); then
    print -r -- "report_vague_name needs a line and a name" >&2

    return 2
  fi

  if ((${VAGUE_NAMES[(Ie)${2}]})); then
    report "${1}" no_vague_names "${2} says nothing about the value"
  fi

  return 0
}

# Rejects zsh's special parameters as variables, such as `local path`.
rule_no_special_names() {
  local declared_name
  local -i index position

  for ((index = 1; index <= ${#STATEMENT_TEXTS}; index++)); do
    read_declared_names "${STATEMENT_TEXTS[index]}"

    for ((position = 1; position <= ${#DECLARED_NAMES}; position++)); do
      declared_name="${DECLARED_NAMES[position]}"

      if is_meant_special "${DECLARING_KEYWORDS[position]}" \
        "${declared_name}"; then
        continue
      fi

      if ((${SPECIAL_NAMES[(Ie)${declared_name}]})); then
        report "${STATEMENT_LINES[index]}" no_special_names \
          "${declared_name} is special to zsh, so choose another name"
      fi
    done
  done

  return 0
}

if ! collect_special_names; then
  return 2
fi

# Rejects names such as data and tmp, which say nothing about the value.
rule_no_vague_names() {
  local assigned_name declared_name statement_text word
  local -i index

  for ((index = 1; index <= ${#STATEMENT_TEXTS}; index++)); do
    statement_text="${STATEMENT_TEXTS[index]}"
    read_declared_names "${statement_text}"

    for declared_name in "${DECLARED_NAMES[@]}"; do
      report_vague_name "${STATEMENT_LINES[index]}" "${declared_name}"
    done

    # Assignments lead a statement, as in `name=1 data=2` or `data+=(a)`.
    for word in ${=statement_text}; do
      if [[ ${word} != [A-Za-z_]*=* ]]; then
        break
      fi

      assigned_name="${word%%=*}"
      report_vague_name "${STATEMENT_LINES[index]}" "${assigned_name%+}"
    done
  done

  return 0
}

# Checks each setopt name, because a bad one doesn't stop the script.
#
# - Only a setopt command's own words are names, so a separator or a redirect
#   ends them, and another setopt after a separator starts them again.
#
# - A word holding a quote or a `$` is skipped, as its name isn't known here.
rule_setopt_names_exist() {
  local -a separators=(
    ";" ";;" ";&" ";|" "&" "&&" "&|" "&!" "|" "|&" "||" "(" ")" "{" "}"
  )
  local previous_word word
  local -i index is_reading

  for ((index = 1; index <= ${#STATEMENT_TEXTS}; index++)); do
    if [[ ${STATEMENT_TEXTS[index]} != *setopt[[:space:]]* ]]; then
      continue
    fi

    is_reading=0
    previous_word=";"

    # (z) splits the statement the way the shell would.
    for word in "${(@z)STATEMENT_TEXTS[index]}"; do
      if [[ ${separators[(Ie)${word}]} != 0 || ${word} == *[\<\>]* ]]; then
        is_reading=0
      elif ((${separators[(Ie)${previous_word}]})); then
        is_reading=0

        if [[ ${word} == (un|)setopt ]]; then
          is_reading=1
        fi
      elif [[ ${is_reading} == 1 && ${word} != (-*|*[\$\"\']*) ]]; then
        if ! is_real_option "${word}"; then
          report "${STATEMENT_LINES[index]}" setopt_names_exist \
            "${word} isn't an option"
        fi
      fi

      previous_word="${word}"
    done
  done

  return 0
}
