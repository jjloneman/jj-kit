# Reads a file into the views the rules check, and reports what they find.
#
# - It's public: a repo's own rules use it, and a tool may source it by itself,
#   from the folder `--lib-dir` prints. The README lists what it promises.
#
# - A tool that sources it sets VIEW_DIR, a folder for the views, before it
#   calls load_views or collect_statements.

# The folder this file and its awk programs are in, unless the caller set it.
if ((${+LINT_DIR} == 0)); then
  typeset -g LINT_DIR="${${(%):-%x}:A:h}"
fi

source "${LINT_DIR}/report.zsh"

# The lines of the file being checked, one array per view.
typeset -ga CODE_LINES COMMENT_LINES EXPAND_LINES SOURCE_LINES

# Whether each line starts inside a quote or a heredoc, as 1 or 0.
typeset -ga TEXT_LINES

# The file's statements, with continued lines joined.
typeset -ga STATEMENT_LINES STATEMENT_TEXTS

# The top-level functions of the file being checked.
typeset -ga FUNCTION_ENDS FUNCTION_NAMES FUNCTION_STARTS

# Lists what the last call to read_declared_names found on its line.
typeset -ga DECLARED_NAMES

typeset -g CURRENT_FILE=""
typeset -g TRIMMED_LINE=""

# The name find_opening_name last read, or nothing.
typeset -g OPENING_NAME=""

# How many parentheses are open before each line, and after the last one.
typeset -ga PAREN_SUMS

# The lowest sum after each line or any later one, from the last line back.
typeset -ga PAREN_LOWS

# Finds each top-level function's name and the lines it spans.
#
# - The `{` may be on the name's line or the next one that isn't blank.
#
# - Only an open function can close, so a plain `{ ...; }` block can't shift the
#   spans, and a function may close on the line that opened it.
#
# - One still open where the next starts, such as one whose `}` is indented,
#   ends there, so every later end still belongs to its own function.
collect_functions() {
  local -a ends=() names=() starts=()
  local -i index=0 start=0
  local code_line pending_name=""

  for code_line in "${CODE_LINES[@]}"; do
    index=$((index + 1))
    find_opening_name "${code_line}"
    trim_line "${code_line}"

    if [[ -n ${OPENING_NAME} ]]; then
      pending_name="${OPENING_NAME}"
      start="${index}"
      trim_line "${code_line#*\)}"
    fi

    if [[ -n ${pending_name} && ${TRIMMED_LINE} == "{"* ]]; then
      if ((${#ends} < ${#names})); then
        ends+=("$((start - 1))")
      fi

      names+=("${pending_name}")
      starts+=("${start}")
      pending_name=""

      if [[ ${TRIMMED_LINE} == *"}"* ]]; then
        ends+=("${index}")
      fi
    elif [[ ${#ends} -lt ${#names} && ${code_line} == "}"* ]]; then
      ends+=("${index}")
    elif [[ -n ${TRIMMED_LINE} ]]; then
      pending_name=""
    fi
  done

  typeset -ga FUNCTION_ENDS=("${ends[@]}") FUNCTION_NAMES=("${names[@]}")
  typeset -ga FUNCTION_STARTS=("${starts[@]}")

  return 0
}

# Joins continued lines and open parentheses into one statement each.
#
# - A multi-line array can hold a command, so it has to read as one statement.
#
# - A line ending in an operator isn't joined to the next, so a finding stays on
#   the line it's about.
#
# - A line that opens a parenthesis nothing later closes, such as one in nested
#   quotes, joins no line to it, so no rule skips the rest of the file.
#
# - A case branch's `)` has no opener, so the count never goes below zero.
#
# - The lines are counted once, as zsh counts them again on every use.
#
# - The arrays are built here and published once, since adding to a global from
#   a function warns, and copying it for each line took 30 seconds at 8,000.
collect_statements() {
  local -a lines=() texts=()
  local code_line statement=""
  local -i index=0 line_count="${#CODE_LINES}" open_count=0 start=0

  sum_parens

  for code_line in "${CODE_LINES[@]}"; do
    index=$((index + 1))

    if [[ -z ${statement} ]]; then
      start="${index}"
    fi

    statement+=" ${code_line%\\}"

    if ((open_count > 0 || \
      PAREN_LOWS[line_count - index + 1] <= PAREN_SUMS[index])); then
      open_count=$((open_count + PAREN_SUMS[index + 1] - PAREN_SUMS[index]))
    fi

    if ((open_count < 0)); then
      open_count=0
    fi

    if [[ ${open_count} == 0 && ${code_line} != *\\ ||
      ${index} == "${line_count}" ]]; then
      lines+=("${start}")
      texts+=("${statement}")
      statement=""
    fi
  done

  typeset -ga STATEMENT_LINES=("${lines[@]}") STATEMENT_TEXTS=("${texts[@]}")

  write_statement_view

  return "$?"
}

# Puts the name of the function a line of code starts in OPENING_NAME, or
# nothing.
#
# - It sets a global because this runs for every line, where `$(...)` would fork
#   each time.
find_opening_name() {
  local name="${1%%\(*}"

  typeset -g OPENING_NAME=""

  if [[ ${1} != [^[:space:]\(]*"()"* || ${1} != "${name}()"* ]]; then
    return 0
  fi

  # `name=()` is an empty list, and quotes or `$` make a name this can't know.
  if [[ ${name} == *[=\$\"\']* ]]; then
    return 0
  fi

  trim_line "${name#function[[:space:]]}"
  typeset -g OPENING_NAME="${TRIMMED_LINE}"

  return 0
}

# Loads the file's views into arrays and files for the rules to read.
#
# - The path awk gets starts with a folder, as it reads a bare `a=b.zsh` as an
#   assignment and `-x.zsh` as an option.
load_views() {
  if ((${#} != 1)); then
    print -r -- "load_views needs a path" >&2

    return 2
  fi

  local file_path="${1}" view_name view_text
  typeset -g CURRENT_FILE="${1}"

  if [[ ${1} != /* ]]; then
    file_path="./${1}"
  fi

  for view_name in code comment expand text; do
    if ! LC_ALL=C /usr/bin/awk -v view="${view_name}" \
      -f "${LINT_DIR}/mask.awk" "${file_path}" \
      > "${VIEW_DIR:?}/${view_name}"; then
      tool_error "could not read ${1}"

      return 2
    fi
  done

  # (f) splits on newlines, and @ with quotes keeps the blank lines.
  view_text="$(< "${1}")"
  typeset -ga SOURCE_LINES=("${(@f)view_text}")
  view_text="$(< "${VIEW_DIR}/code")"
  typeset -ga CODE_LINES=("${(@f)view_text}")
  view_text="$(< "${VIEW_DIR}/expand")"
  typeset -ga EXPAND_LINES=("${(@f)view_text}")
  view_text="$(< "${VIEW_DIR}/comment")"
  typeset -ga COMMENT_LINES=("${(@f)view_text}")
  view_text="$(< "${VIEW_DIR}/text")"
  typeset -ga TEXT_LINES=("${(@f)view_text}")
  collect_functions
  collect_statements

  return "$?"
}

# Fills PAREN_SUMS and PAREN_LOWS from the code lines.
#
# - One alone in a bracket class, as in `[(]`, is a character, so it's skipped.
#   The code view has already blanked one alone in nested quotes.
#
# - Together they say in one look whether a line's parentheses ever close, where
#   reading on to the end for each one took minutes on 2,000 such lines.
sum_parens() {
  local -a lows=() sums=()
  local closers code_line counted openers
  local -i index lowest sum=0

  sums+=("${sum}")

  for code_line in "${CODE_LINES[@]}"; do
    counted="${code_line//\[[\(\)]\]/}"
    openers="${counted//[^\(]/}"
    closers="${counted//[^\)]/}"
    sum=$((sum + ${#openers} - ${#closers}))
    sums+=("${sum}")
  done

  lowest="${sum}"

  for ((index = ${#sums}; index > 1; index--)); do
    if ((sums[index] < lowest)); then
      lowest="${sums[index]}"
    fi

    lows+=("${lowest}")
  done

  typeset -ga PAREN_LOWS=("${lows[@]}") PAREN_SUMS=("${sums[@]}")

  return 0
}

# Puts a line with its outer whitespace removed into TRIMMED_LINE.
#
# - It avoids `[[:space:]]#`, which needs extended_glob, and sets a global
#   because this runs for every line, where `$(...)` would fork each time.
trim_line() {
  if ((${#} != 1)); then
    print -r -- "trim_line needs a line" >&2

    return 2
  fi

  local trimmed="${1}"

  trimmed="${trimmed#"${trimmed%%[![:space:]]*}"}"
  trimmed="${trimmed%"${trimmed##*[![:space:]]}"}"
  typeset -g TRIMMED_LINE="${trimmed}"

  return 0
}

# Writes the statement view, one per line, which report_pattern maps back to
# their source lines.
#
# - Unchecked, a full disk would leave the last file's statements here, and the
#   rules would read those.
write_statement_view() {
  if ! print -rl -- "${STATEMENT_TEXTS[@]}" > "${VIEW_DIR:?}/statement"; then
    tool_error "could not write the statements of ${CURRENT_FILE}"

    return 2
  fi

  return 0
}
