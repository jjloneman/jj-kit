# The settings a config can give, with their kinds and defaults.

# Every setting, with the kind of value it takes.
typeset -grA SETTING_TYPES=(
  BRACES_SPECIAL_PARAMETERS flag
  DISABLED_RULES list
  ENTRY_FILES list
  FILE_LINE_LIMIT count
  FUNCTION_LINE_LIMIT count
  HEADER_DEPTH count
  HEADER_PARTS list
  IGNORED_FILES list
  LINE_WIDTH_LIMIT count
  LOCAL_RULE_FILES list
  PER_FILE_LINE_LIMITS map
  ROOT_RUN_FILES list
  SCRIPT_FILES list
  SCRIPT_NEEDS_EXECUTE_BIT flag
  SCRIPT_NEEDS_HEADER flag
  SHEBANG text
  SORT_IGNORES_CASE flag
  SORT_LOCALE locale
  SOURCED_FILES list
  VAGUE_NAMES list
)

# Prints each setting's name and kind, sorted.
list_settings() {
  local setting_name

  for setting_name in "${(@ok)SETTING_TYPES}"; do
    print -r -- "${setting_name} ${SETTING_TYPES[${setting_name}]}"
  done

  return 0
}

# Gives every setting its default, which a config then replaces.
set_default_settings() {
  local options_part="setopt no_short_loops no_unset pipe_fail typeset_silent"

  options_part+=" warn_create_global warn_nested_var"
  typeset -g BRACES_SPECIAL_PARAMETERS=0
  typeset -ga DISABLED_RULES=()
  typeset -ga ENTRY_FILES=()
  typeset -g FILE_LINE_LIMIT=300
  typeset -g FUNCTION_LINE_LIMIT=40
  typeset -g HEADER_DEPTH=15
  typeset -ga HEADER_PARTS=(
    "emulate -R zsh"
    "${options_part}"
    "unset CDPATH"
    "path=("
    "hash -r"
  )
  typeset -ga IGNORED_FILES=()
  typeset -g LINE_WIDTH_LIMIT=80
  typeset -ga LOCAL_RULE_FILES=()
  typeset -gA PER_FILE_LINE_LIMITS=()
  typeset -ga ROOT_RUN_FILES=()
  typeset -ga SCRIPT_FILES=()
  typeset -g SCRIPT_NEEDS_EXECUTE_BIT=0
  typeset -g SCRIPT_NEEDS_HEADER=0
  typeset -g SHEBANG="#!/bin/zsh -f"
  typeset -g SORT_IGNORES_CASE=1
  typeset -g SORT_LOCALE=C
  typeset -ga SOURCED_FILES=()
  typeset -ga VAGUE_NAMES=(data obj res tmp val)

  return 0
}
