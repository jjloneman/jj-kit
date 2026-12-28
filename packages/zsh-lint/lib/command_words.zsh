# Finds the commands a file runs, and splits one into its words.

# Each command line's code, its text with single quotes blanked, its source and
# the line it starts on.
typeset -ga COMMAND_CODES COMMAND_EXPANDS COMMAND_LINES COMMAND_SOURCES

# Lists what the last call to find_commands found, as `index:column`.
typeset -ga COMMAND_HITS

# Lists the words of the last command read_hit read, its name first.
typeset -ga COMMAND_WORDS

# The code before the last hit, less its path and any `command` in front.
typeset -g HIT_BEFORE=""

# The command line the last hit is in, and where the command starts in it.
typeset -gi HIT_COLUMN=0 HIT_INDEX=0

# Joins the lines that make up one command line, and writes the command view.
#
# - A line joins the next one after a `\` or a `|`, and inside a quote or a
#   heredoc. Unlike a statement, an open parenthesis joins nothing, so the
#   commands of a block stay apart.
#
# - The three texts are joined alike, so a column means the same in each.
collect_commands() {
  local -a codes=() expands=() lines=() sources=()
  local code="" code_line expand="" newline=$'\n' source_text=""
  local -i index=0 line_count="${#CODE_LINES}" start=1

  for code_line in "${CODE_LINES[@]}"; do
    index=$((index + 1))
    code+="${code_line}"
    expand+="${EXPAND_LINES[index]:-}"
    source_text+="${SOURCE_LINES[index]:-}"

    if ((index < line_count)); then
      if [[ ${code_line} == *\\ ]]; then
        code="${code%?} "
        expand="${expand%?} "
        source_text="${source_text%?} "
        continue
      elif goes_on_after "${index}"; then
        code+=" "
        expand+="${newline}"
        source_text+="${newline}"
        continue
      fi
    fi

    codes+=("${code}")
    expands+=("${expand}")
    lines+=("${start}")
    sources+=("${source_text}")
    code="" expand="" source_text=""
    start=$((index + 1))
  done

  typeset -ga COMMAND_CODES=("${codes[@]}") COMMAND_EXPANDS=("${expands[@]}")
  typeset -ga COMMAND_LINES=("${lines[@]}") COMMAND_SOURCES=("${sources[@]}")

  write_command_view

  return "$?"
}

# Fills COMMAND_HITS with each place the file runs a command of this name.
find_commands() {
  if ((${#} != 1)); then
    print -r -- "find_commands needs a name" >&2

    return 2
  fi

  local found

  set_command_position
  typeset -ga COMMAND_HITS=()

  if ! found="$(LC_ALL=C BEFORE_NAME="${COMMAND_POSITION}\$" \
    /usr/bin/awk -v name="${1}" -f "${LINT_DIR}/find_commands.awk" \
    "${VIEW_DIR}/command")"; then
    tool_error "could not look for ${1}"

    return 2
  fi

  if [[ -n ${found} ]]; then
    typeset -ga COMMAND_HITS=("${(@f)found}")
  fi

  return 0
}

# Reports whether a command goes on after a line that has no `\`, as it ends in
# a `|`, or inside a quote or a heredoc.
goes_on_after() {
  if ((${#} != 1)); then
    print -r -- "goes_on_after needs a line's index" >&2

    return 2
  fi

  if [[ ${TEXT_LINES[${1} + 1]:-0} == 1 ]]; then
    return 0
  fi

  # Only a line that holds one is worth trimming, as this runs for every line.
  if [[ ${CODE_LINES[${1}]} != *\|* ]]; then
    return 1
  fi

  trim_line "${CODE_LINES[${1}]}"
  [[ ${TRIMMED_LINE} == *\| ]]

  return "$?"
}

# Splits the command a text starts with into COMMAND_WORDS.
#
# - Zsh splits it itself, dropping comments. A separator ends the command, and a
#   redirect goes with its target, so neither reads as an argument.
read_command_words() {
  if ((${#} != 1)); then
    print -r -- "read_command_words needs a text" >&2

    return 2
  fi

  local separators="&);|}"
  local -a words=()
  local word
  local -i is_target=0

  for word in "${(@Z:C:)1}"; do
    if ((is_target)); then
      is_target=0
      continue
    fi

    # A `<(...)` or `>(...)` is an argument, unlike a redirect.
    if [[ ${word} == (\<|\>)\(* ]]; then
      words+=("${word}")
    elif [[ ${word} == (|[0-9]|\&)(\<|\>)* ]]; then
      is_target=1
    elif [[ ${separators} == *"${word[1]}"* ]]; then
      break
    else
      words+=("${word}")
    fi
  done

  typeset -ga COMMAND_WORDS=("${words[@]}")

  return 0
}

# Reads one hit into HIT_BEFORE, HIT_COLUMN, HIT_INDEX and COMMAND_WORDS.
#
# - The `expand` text shows no single-quoted text, and `source` shows it all.
#
# - Awk counted the column in bytes, so this must too.
read_hit() {
  setopt local_options no_multibyte

  if ((${#} != 2)); then
    print -r -- "read_hit needs a hit and expand or source" >&2

    return 2
  fi

  local before last_word text="${COMMAND_EXPANDS[${1%%:*}]}"

  typeset -gi HIT_COLUMN="${1#*:}" HIT_INDEX="${1%%:*}"
  before="${COMMAND_CODES[HIT_INDEX]}"
  before="${before[1,HIT_COLUMN-1]}"
  last_word="${before##*[[:space:]\(]}"

  if [[ ${last_word} == */ ]]; then
    before="${before%"${last_word}"}"
  fi

  trim_line "${before}"
  before="${TRIMMED_LINE}"

  if [[ ${before} == *[[:space:]\(]command ]]; then
    trim_line "${before%command}"
    before="${TRIMMED_LINE}"
  fi

  typeset -g HIT_BEFORE="${before}"

  if [[ ${2} == source ]]; then
    text="${COMMAND_SOURCES[HIT_INDEX]}"
  fi

  read_command_words "${text[HIT_COLUMN,-1]}"

  return 0
}

# Writes the command view, one command line per line, which report_pattern maps
# back to their source lines.
write_command_view() {
  if ! print -rl -- "${COMMAND_CODES[@]}" > "${VIEW_DIR:?}/command"; then
    tool_error "could not write the command lines of ${CURRENT_FILE}"

    return 2
  fi

  return 0
}
