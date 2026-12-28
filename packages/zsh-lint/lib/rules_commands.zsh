# Rules about what a command's output is used for.

# A git command's words, from its subcommand on, as read_git_words left them.
typeset -ga GIT_WORDS

# The flags read_plain_flags read, with the `-` in front.
typeset -g PLAIN_FLAGS=""

# Reports whether the `print` in COMMAND_WORDS has both `-P` and a value.
#
# - The words come from the expand text, so a `$` still in one expands, unless a
#   backslash comes before it or it opens a `$'...'`.
prints_prompt_data() {
  local word
  local -i has_prompt=0 has_value=0 is_option=1 is_option_value=0

  for word in "${(@)COMMAND_WORDS[2,-1]}"; do
    if ((is_option_value)); then
      is_option_value=0
      continue
    fi

    if [[ ${is_option} == 1 && ${word} == -* ]]; then
      if [[ ${word} == (-|--) ]]; then
        is_option=0
      elif [[ ${word} == *P* ]]; then
        has_prompt=1
      fi

      if [[ ${word} == -*[CXfuvx] ]]; then
        is_option_value=1
      fi

      continue
    fi

    is_option=0
    word="${${word//\\?/}//\$\'/}"

    if [[ ${word} == *[\$\`]* ]]; then
      has_value=1
    fi
  done

  ((has_prompt && has_value))

  return "$?"
}

# Reports whether the git command in COMMAND_WORDS prints file names, and so
# may quote them.
prints_quoted_paths() {
  local command_name word
  local -i has_names=0

  read_git_words
  command_name="${GIT_WORDS[1]:-}"

  if [[ ${command_name} == ls-files ]]; then
    has_names=1
  fi

  for word in "${(@)GIT_WORDS[2,-1]}"; do
    if [[ ${word} == -- ]]; then
      break
    elif [[ ${word} == (--null|--error-unmatch) ]]; then
      return 1
    elif [[ ${command_name}:${word} == diff:--name-(only|status) ||
      ${command_name}:${word} == grep:--(files-with*|name-only) ]]; then
      has_names=1
    elif [[ ${word} == -[^-]* ]]; then
      read_plain_flags "${command_name}" "${word}"

      if [[ ${PLAIN_FLAGS} == *z* ]]; then
        return 1
      elif [[ ${command_name} == grep && ${PLAIN_FLAGS} == *[Ll]* ]]; then
        has_names=1
      fi
    fi
  done

  ((has_names))

  return "$?"
}

# Reads the git command in COMMAND_WORDS into GIT_WORDS, from its subcommand on.
read_git_words() {
  local -a words=("${(@)COMMAND_WORDS[2,-1]}")

  # Git's own options come first, and these take the next word as a value.
  while [[ ${words[1]:-} == -* ]]; do
    if [[ ${words[1]} == (-C|-c|--git-dir|--namespace|--work-tree) ]]; then
      words=("${(@)words[2,-1]}")
    fi

    words=("${(@)words[2,-1]}")
  done

  typeset -ga GIT_WORDS=("${words[@]}")

  return 0
}

# Puts a bundle's flags into PLAIN_FLAGS, up to the first that takes a value.
#
# - What follows that one is its value, as in `-ez`. The three commands don't
#   share them: `-m` takes one in `git grep` and none in `git ls-files`.
read_plain_flags() {
  if ((${#} != 2)); then
    print -r -- "read_plain_flags needs a git command and a word" >&2

    return 2
  fi

  local flags

  case "${1}" in
    grep)
      flags="${2%%[ABCOefm]*}"
      ;;
    ls-files)
      flags="${2%%[Xx]*}"
      ;;
    *)
      flags="${2%%[A-Zl]*}"
      ;;
  esac

  typeset -g PLAIN_FLAGS="${flags}"

  return 0
}

# Asks for `-z` where git prints file names, as it quotes unusual ones without.
#
# - A `[[ -n ]]` or `[[ -z ]]` test and `ls-files --error-unmatch` only ask
#   whether there are any names, so they pass.
rule_git_paths_use_z() {
  local hit

  if ! find_commands git; then
    return 2
  fi

  for hit in "${COMMAND_HITS[@]}"; do
    read_hit "${hit}" expand

    if [[ ${HIT_BEFORE} == *\[\[*[[:space:]]-[nz][[:space:]](\"|)\$\( ]]; then
      continue
    fi

    if prints_quoted_paths; then
      report "${COMMAND_LINES[HIT_INDEX]}" git_paths_use_z \
        "use -z and split on NUL, as git quotes unusual file names"
    fi
  done

  return 0
}

# Rejects `! a | b`, where a failure of `a` reads as `b` finding nothing.
#
# - A `|` counts only outside parentheses and `${...}`, so neither the pipeline
#   in a `$(...)` argument nor `${a:|b}` is taken for the negated one.
#
# - In `((`, a `!` and a `|` are arithmetic.
rule_no_negated_pipeline() {
  local gap='[[:space:]]'
  local group='\(([^()]|\([^()]*\))*\)'
  local keyword='(if|elif|while|until|then|do|else)'
  local opener="(^|[;&|){]|(^|[^(])\\(|(^|${gap})${keyword}${gap})"
  local braces="[{]([^{}]|[{]([^{}]|[{][^{}]*[}])*[}])*[}]"
  local whole="\\\$[^;&|(){]|\\\$?${group}|\\\$${braces}"
  local first="([^\$;&|()]|[<>]&|&>|>\\||${whole})*([^\$<>;&|()]|${whole})"

  report_pattern no_negated_pipeline command \
    "${opener}${gap}*!${gap}${first}\\|&?([^|]|\$)" \
    "this can't tell a failure before the | from no match; run that first"

  return 0
}

# Rejects `${$(...)}`, a command's output expanded as it arrives.
#
# - An assignment keeps the command's status, but an argument, a test and a
#   `case` lose it, and a `:-` default hides that there was no output.
#
# - With flags, as in `${(f)"$(cmd)"}`, it's how zsh splits lines, so it passes.
rule_no_nested_substitution() {
  report_pattern no_nested_substitution expand '\$\{"?\$\(([^(]|$)' \
    "assign the output and check its status, then expand the variable"

  return 0
}

# Rejects a value in `print -P`, which reads a `%` in it as a prompt escape.
rule_no_prompt_data() {
  local hit

  if ! find_commands print; then
    return 2
  fi

  for hit in "${COMMAND_HITS[@]}"; do
    # Splitting a command's words is slow, and most prints have no `-P`.
    if [[ ${COMMAND_CODES[${hit%%:*}]} != *[[:space:]]-*P* ]]; then
      continue
    fi

    read_hit "${hit}" expand

    if prints_prompt_data; then
      report "${COMMAND_LINES[HIT_INDEX]}" no_prompt_data \
        "a % in the value is read as a prompt escape; use print -r --"
    fi
  done

  return 0
}
