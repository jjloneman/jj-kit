# Finds the files to check, and says how each one is used.

# The class set_file_class last found: entry, script, sourced, or none.
typeset -g CURRENT_CLASS=""

# How many bytes of a file's first line are read, enough for any shebang.
typeset -gri FIRST_LINE_BYTES=256

# The files under the root that git or the walk found, before any is ruled out.
typeset -ga LISTED_FILES=()

# The files to check, relative to the root and sorted.
typeset -ga TARGETS=()

# Fills TARGETS with the zsh files under the current folder.
#
# - A symlink is never followed, and a submodule is a folder here, so both are
#   left out.
discover_targets() {
  local listed_file
  local -a found_files=()

  if ! list_files; then
    return 2
  fi

  for listed_file in "${LISTED_FILES[@]}"; do
    if [[ -L ${listed_file} || ! -f ${listed_file} ]]; then
      continue
    fi

    if matches_any "${listed_file}" "${IGNORED_FILES[@]}"; then
      continue
    fi

    if is_zsh_file "${listed_file}"; then
      found_files+=("${listed_file}")
    fi
  done

  typeset -gaU TARGETS=("${(@o)found_files}")

  return 0
}

# Reports whether a file opens with a zsh shebang or a completion's tag.
has_zsh_first_line() {
  if ((${#} != 1)); then
    print -r -- "has_zsh_first_line needs a path" >&2

    return 2
  fi

  local first_line=""

  # sysread fails at the end of a file, so an empty one would read as an error.
  if [[ ! -s ${1} ]]; then
    return 1
  fi

  if ! sysread -s "${FIRST_LINE_BYTES}" first_line < "${1}"; then
    tool_error "could not read ${(V)1}"

    return 1
  fi

  first_line="${first_line%%$'\n'*}"

  if [[ ${first_line} == ("#compdef"|"#autoload")(|[[:space:]]*) ]]; then
    return 0
  fi

  if [[ ${first_line} == "#!"*[/[:space:]]zsh(|[[:space:]]*) ]]; then
    return 0
  fi

  return 1
}

# Reports whether a file is zsh, by the config's globs, its name or first line.
is_zsh_file() {
  if ((${#} != 1)); then
    print -r -- "is_zsh_file needs a path" >&2

    return 2
  fi

  local file_name="${1:t}"

  set_file_class "${1}"

  if [[ -n ${CURRENT_CLASS} || ${file_name} == (*.zsh|*.zsh-theme) ]]; then
    return 0
  fi

  if [[ ${file_name} == (|.)z(shenv|shrc|profile|login|logout) ]]; then
    return 0
  fi

  has_zsh_first_line "${1}"

  return "$?"
}

# Fills LISTED_FILES from git, or by walking the folder outside a repo.
#
# - Git's own variables are cleared first, as a hook inherits a GIT_DIR that
#   would list another repo's files.
#
# - Git says "not a git repository" for a broken `.git` link too, which stops
#   the run. It adds "(or any" of the parents where it finds no repo, which
#   includes a `.git` folder too damaged for it to count as one.
list_files() {
  local git_message

  if ((USES_GIT == 0)); then
    walk_files

    return "$?"
  fi

  unset "${(@f)$(git rev-parse --local-env-vars)}"
  git_message="$(LC_ALL=C git rev-parse --is-inside-work-tree 2>&1)"

  case "${git_message}" in
    *"not a git repository (or any"*)
      walk_files

      return "$?"
      ;;
    true)
      list_git_files

      return "$?"
      ;;
    *)
      tool_error "git failed, and --no-git skips it: ${git_message}"

      return 2
      ;;
  esac
}

# Fills LISTED_FILES with the tracked files and the new, unignored ones.
list_git_files() {
  local listed

  if ! listed="$(git ls-files -z --cached --others --exclude-standard)"; then
    tool_error "git could not list the files"

    return 2
  fi

  typeset -ga LISTED_FILES=("${(@0)listed}")

  return 0
}

# Reports whether a path matches any of the globs after it.
#
# - `*` crosses folders here, as in any `[[ ]]` pattern.
#
# - glob_subst makes a glob's text a pattern, as Prettier can't parse the
#   `${~name}` that would do the same.
matches_any() {
  setopt local_options glob_subst

  if ((${#} < 1)); then
    print -r -- "matches_any needs a path" >&2

    return 2
  fi

  local file_path="${1}" glob_text

  shift

  for glob_text in "$@"; do
    if [[ ${file_path} == ${glob_text} ]]; then
      return 0
    fi
  done

  return 1
}

# Requires every file found to be in one of the config's classes.
#
# - A script no class names would otherwise skip the shebang and header rules
#   without a word.
repo_rule_unclassified_file() {
  local target

  for target in "${TARGETS[@]}"; do
    set_file_class "${target}"

    if [[ -z ${CURRENT_CLASS} ]]; then
      typeset -g CURRENT_FILE="${target}"
      report 1 unclassified_file \
        "add it to ENTRY_FILES, SCRIPT_FILES, SOURCED_FILES or IGNORED_FILES"
    fi
  done

  return 0
}

# Puts how a file is used, from the config's globs, into CURRENT_CLASS.
#
# - `sourced` wins over `script`, and `script` over `entry`, so a broad glob
#   can hold a narrower one's files.
#
# - It sets a global because this runs for every file, where `$(...)` would
#   fork each time.
set_file_class() {
  if ((${#} != 1)); then
    print -r -- "set_file_class needs a path" >&2

    return 2
  fi

  typeset -g CURRENT_CLASS=""

  # The config is only ever sourced, so no repo has to list it.
  if matches_any "${1}" "${CONFIG_NAME}" "${SOURCED_FILES[@]}"; then
    typeset -g CURRENT_CLASS=sourced
  elif matches_any "${1}" "${SCRIPT_FILES[@]}"; then
    typeset -g CURRENT_CLASS=script
  elif matches_any "${1}" "${ENTRY_FILES[@]}"; then
    typeset -g CURRENT_CLASS=entry
  fi

  return 0
}

# Fills LISTED_FILES by walking the folder, skipping `node_modules`.
walk_files() {
  local listed

  if ! listed="$(find . \( -name .git -o -name node_modules \) -prune \
    -o -type f -print0)"; then
    tool_error "could not list every folder"

    return 2
  fi

  typeset -ga LISTED_FILES=("${(@0)listed}")
  typeset -ga LISTED_FILES=("${(@)LISTED_FILES#./}")

  return 0
}
