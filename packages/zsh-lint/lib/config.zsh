# Loads and checks the settings in a repo's zsh-lint.config.zsh.

# These marks go around the settings the config's subshell prints.
typeset -gr SETTINGS_END=$'\x1eend'
typeset -gr SETTINGS_START=$'\x1esettings'

# Whether the config ran to its last line, which the text added there sets.
typeset -gi DID_CONFIG_END=0

# Reports a setting whose value isn't the kind it takes.
#
# - Its messages go to stderr, which load_config reads as a failed config.
check_setting() {
  if ((${#} != 1)); then
    print -r -- "check_setting needs a name" >&2

    return 2
  fi

  local kind="${SETTING_TYPES[${1}]}"

  if ! is_setting_shape "${1}" "${kind}"; then
    return 1
  fi

  case "${kind}" in
    count)
      check_setting_counts "${1}" "${(P)1}"

      return "$?"
      ;;
    flag)
      check_setting_flag "${1}" "${(P)1}"

      return "$?"
      ;;
    locale)
      check_setting_locale "${1}" "${(P)1}"

      return "$?"
      ;;
    map)
      check_setting_counts "${1}" "${(@Pv)1}"

      return "$?"
      ;;
    *) ;;
  esac

  return 0
}

# Reports any value that isn't a whole number of 1 or more.
check_setting_counts() {
  local setting_name="${1:-}" setting_value

  for setting_value in "${@[2,-1]}"; do
    # Six digits is far past any file, and well short of overflowing.
    if [[ ${setting_value} != <1-999999> ]]; then
      print -r -- \
        "${setting_name} takes numbers from 1 to 999999," \
        "not ${setting_value}" >&2

      return 1
    fi
  done

  return 0
}

# Reports a flag that's neither on nor off.
check_setting_flag() {
  if [[ ${2:-} != (0|1) ]]; then
    print -r -- "${1:-} takes 0 or 1, not ${2:-}" >&2

    return 1
  fi

  return 0
}

# Reports a locale macOS doesn't have, which zsh would sort as C in silence.
check_setting_locale() {
  local -a known_locales

  known_locales=("${(@f)$(locale -a)}")

  if ((${known_locales[(Ie)${2:-}]} == 0)); then
    print -r -- "${1:-} takes a name locale -a prints, not ${2:-}" >&2

    return 1
  fi

  return 0
}

# Checks that a setting is still a single value, a list or a map.
is_setting_shape() {
  if ((${#} != 2)); then
    print -r -- "is_setting_shape needs a name and a kind" >&2

    return 2
  fi

  # The type's first word, which (P) can't be nested with.
  local shape="${(Pt)1}"

  shape="${shape%%-*}"

  case "${2}" in
    list)
      if [[ ${shape} != array ]]; then
        print -r -- "${1} takes a list, as ${1}=(…)" >&2

        return 1
      fi
      ;;
    map)
      if [[ ${shape} != association ]]; then
        print -r -- "${1} takes pairs, as ${1}=(<file> <number>)" >&2

        return 1
      fi
      ;;
    *)
      if [[ ${shape} == (array|association) ]]; then
        print -r -- "${1} takes one value, not a list" >&2

        return 1
      fi
      ;;
  esac

  return 0
}

# Reads a config's settings into this shell, or fails with a message.
#
# - The config runs in a subshell, as `exit 0` in a sourced file would end the
#   linter as a pass, and its options, traps and folder would leak.
#
# - Anything it prints fails it, since zsh carries on after a mistyped command
#   with only a message.
load_config() {
  if ((${#} != 1)); then
    print -r -- "load_config needs a path" >&2

    return 2
  fi

  local config_output printed settings

  if [[ ! -f ${1} || ! -r ${1} ]]; then
    print -r -- "could not read the config ${1}" >&2

    return 2
  fi

  config_output="$(print_config_settings "${1}" 2>&1)"
  printed="${config_output%%"${SETTINGS_START}"*}"

  if [[ -n ${printed} ]]; then
    print -r -- "${1} failed:" >&2
    print -r -- "${printed//\(eval\)/line }" >&2

    return 2
  fi

  if [[ ${config_output} != "${SETTINGS_START}"*"${SETTINGS_END}" ]]; then
    print -r -- "${1} stopped before its last line" >&2

    return 2
  fi

  settings="${config_output#"${SETTINGS_START}"}"
  eval "${settings%"${SETTINGS_END}"}"

  typeset -gr "${(@k)SETTING_TYPES}"

  return 0
}

# Runs a config, checks its settings, and prints them for load_config to read.
#
# - Run it only in a subshell. The line added at the end shows the config got
#   there, past any `return` or unfinished heredoc.
#
# - Globs stay as written, since a list of them is for matching later.
#
# - A global of the linter's own that it changed is unknown too, or it would be
#   dropped in silence.
print_config_settings() {
  setopt local_options no_glob no_warn_create_global no_warn_nested_var

  local config_text setting_name
  local -a globals known_globals known_names new_names
  local -i did_fail=0

  config_text="$(< "${1}")"
  known_names=("${(@k)parameters}")
  known_globals=("${(@f)$(print_other_globals)}")
  eval "${config_text}"$'\n'"DID_CONFIG_END=1" >&2
  new_names=("${(@)${(@k)parameters}:|known_names}")
  globals=("${(@f)$(print_other_globals)}")
  new_names+=("${(@)${(@)${(@)known_globals:|globals}%%=*}##* }")

  if ((DID_CONFIG_END == 0)); then
    print -r -- "it stopped before its last line" >&2

    return 1
  fi

  for setting_name in "${(@o)new_names}"; do
    print -r -- "unknown setting: ${setting_name}" >&2
    did_fail=1
  done

  for setting_name in "${(@ok)SETTING_TYPES}"; do
    if ! check_setting "${setting_name}"; then
      did_fail=1
    fi
  done

  if ((did_fail)); then
    return 1
  fi

  print_declarations

  return 0
}

# Prints the settings between their marks, as declarations to evaluate.
#
# - Each is printed as a global, since a `typeset` in the config makes it local
#   to print_config_settings, and load_config would lose it in silence.
print_declarations() {
  print -rn -- "${SETTINGS_START}"
  typeset -p "${(@k)SETTING_TYPES}" EXEMPTIONS \
    | sed -E 's/^(export|typeset) /typeset -g /'
  print -rn -- "${SETTINGS_END}"

  return "$?"
}

# Prints each global that isn't a setting, one declaration a line, to compare
# before and after the config.
#
# - Zsh's own, such as SECONDS, change by themselves, and those listed first
#   change when a config ends, calls exempt or uses cd.
print_other_globals() {
  local global_name
  local -a ignored_names=(
    DID_CONFIG_END EXEMPTIONS EXEMPT_OPTIONS OLDPWD PWD "${(@k)SETTING_TYPES}"
  )

  for global_name in "${(@)${(@ok)parameters}:|ignored_names}"; do
    if [[ ${global_name} != [A-Z]* ]]; then
      continue
    fi

    if [[ ${parameters[${global_name}]} != *(readonly|special)* ]]; then
      typeset -p "${global_name}"
    fi
  done

  return 0
}
