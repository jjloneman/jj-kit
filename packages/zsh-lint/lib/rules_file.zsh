# Rules about the file as a whole.

# A newline, which `\n` in double quotes isn't.
typeset -gr NEWLINE=$'\n'

# Requires the standard header in the files whose class needs one.
rule_entry_header() {
  local header="" header_line header_part

  case "${CURRENT_CLASS}" in
    entry) ;;
    script)
      if ((SCRIPT_NEEDS_HEADER == 0)); then
        return 0
      fi
      ;;
    *)
      return 0
      ;;
  esac

  # A long setopt is continued on the next line, however far that's indented, so
  # join it before comparing.
  for header_line in "${(@)SOURCE_LINES[1,HEADER_DEPTH]}"; do
    if [[ ${header} == *\\ ]]; then
      trim_line "${header_line}"
      header="${header%\\}${TRIMMED_LINE}"
    else
      header+="${NEWLINE}${header_line}"
    fi
  done

  for header_part in "${HEADER_PARTS[@]}"; do
    if [[ ${header} != *"${header_part}"* ]]; then
      report 1 entry_header "the header needs: ${header_part}"
    fi
  done

  return 0
}

# Requires the shebang and execute bit to match how the file is used.
rule_shebang() {
  local first_line="${SOURCE_LINES[1]:-}"

  if [[ ${CURRENT_CLASS} == sourced ]]; then
    if [[ ${first_line} == \#!* ]]; then
      report 1 shebang "a sourced file has no shebang"
    fi

    if [[ -x ${CURRENT_FILE} ]]; then
      report 1 shebang "a sourced file isn't executable"
    fi
  fi

  if [[ ${CURRENT_CLASS} == (entry|script) ]]; then
    if [[ ${first_line} != "${SHEBANG}" ]]; then
      report 1 shebang "the first line must be ${SHEBANG}"
    fi

    if [[ ${CURRENT_CLASS} == entry || ${SCRIPT_NEEDS_EXECUTE_BIT} == 1 ]]; then
      if [[ ! -x ${CURRENT_FILE} ]]; then
        report 1 shebang "this file must be executable"
      fi
    fi
  fi

  return 0
}

# Checks grammar by exit status, as `zsh -n` can print and still exit 0.
#
# - The path starts with a folder, as zsh reads a bare `-x.zsh` as options.
rule_zsh_syntax() {
  local file_path="${CURRENT_FILE}"

  if [[ ${file_path} != /* ]]; then
    file_path="./${file_path}"
  fi

  if ! /bin/zsh -d -f -n +o shortloops "${file_path}" 2> /dev/null; then
    report 1 zsh_syntax "zsh -n rejects this file"
  fi

  return 0
}
