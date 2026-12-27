# Finds the functions of the file being checked. scan.zsh sources this.

# The top-level functions of the file being checked.
typeset -ga FUNCTION_ENDS FUNCTION_NAMES FUNCTION_STARTS

# The name find_opening_name last read, or nothing.
typeset -g OPENING_NAME=""

# Finds each top-level function's name and the lines it spans.
#
# - The `{` may be on the name's line or the next one that isn't blank.
#
# - Only an open function can close, so a plain `{ ...; }` block can't shift the
#   spans, and a function may close on the line that opened it, as
#   has_own_close says.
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

      if has_own_close "${TRIMMED_LINE}"; then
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

# Reports whether the `{` a function's opening line starts with closes on it.
#
# - The pairs after it, as in `${1}`, `{a,b}` or `{ x; }`, are taken out from
#   the inside, so the first `}` left is its own.
#
# - One alone in a bracket class, as in `[{]` or `[^{]`, is a character, so it's
#   skipped. The code view has already blanked one alone in nested quotes.
has_own_close() {
  if ((${#} != 1)); then
    print -r -- "has_own_close needs a line" >&2

    return 2
  fi

  local braces="${1#\{}"

  braces="${braces//\[(|[\^!])[\{\}]\]/}"
  braces="${braces//[^\{\}]/}"

  while [[ ${braces} == *"{}"* ]]; do
    braces="${braces//\{\}/}"
  done

  [[ ${braces} == "}"* ]]
}
