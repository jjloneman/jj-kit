# Reads a config's exemptions, and checks that each still means something.

# What the `exempt` call being read has given so far, by option.
typeset -gA EXEMPT_OPTIONS=()

# Checks that the options read make a whole exemption.
check_exempt_options() {
  if [[ -z ${EXEMPT_OPTIONS[mode]} ]]; then
    print -r -- "it needs --rules or --except" >&2

    return 2
  fi

  if [[ ${EXEMPT_OPTIONS[lines]} != (|<1-999999>-<1-999999>) ]]; then
    print -r -- "--lines takes two line numbers, as 10-20" >&2

    return 2
  fi

  return 0
}

# Exempts a file from some rules, or from every rule but some.
#
# - A config calls it as `exempt <file> --rules <names> --issue <issue>`, or
#   with `--except <names>`, and `--lines <first>-<last>` for part of the file.
#
# - Names are joined by commas. A missing issue is left to the `exemption`
#   finding, so one bad row doesn't stop the run.
exempt() {
  local file_path="${1:-}"
  local -a fields

  if [[ -z ${file_path} || ${file_path} == -* ]]; then
    print -r -- "exempt needs a file first" >&2

    return 2
  fi

  shift

  if ! read_exempt_options "$@"; then
    print -r -- "exempt failed for ${file_path}" >&2

    return 2
  fi

  if ! check_exempt_options; then
    print -r -- "exempt failed for ${file_path}" >&2

    return 2
  fi

  fields=(
    "${file_path}"
    "${EXEMPT_OPTIONS[mode]}"
    "${EXEMPT_OPTIONS[names]}"
    "${EXEMPT_OPTIONS[lines]%-*}"
    "${EXEMPT_OPTIONS[lines]#*-}"
    "${EXEMPT_OPTIONS[issue]}"
  )
  typeset -ga EXEMPTIONS=("${EXEMPTIONS[@]}" "${(@pj:\x1f:)fields}")

  return 0
}

# Reads the options after `exempt <file>` into EXEMPT_OPTIONS.
read_exempt_options() {
  typeset -gA EXEMPT_OPTIONS=(issue "" lines "" mode "" names "")

  while ((${#} > 0)); do
    if ((${#} == 1)); then
      print -r -- "${1} needs a value" >&2

      return 2
    fi

    case "${1}" in
      --except | --rules)
        if [[ -n ${EXEMPT_OPTIONS[mode]} ]]; then
          print -r -- "give --rules or --except, and once" >&2

          return 2
        fi

        EXEMPT_OPTIONS[mode]="${1#--}"
        EXEMPT_OPTIONS[names]="${2}"
        ;;
      --issue | --lines)
        EXEMPT_OPTIONS[${1#--}]="${2}"
        ;;
      *)
        print -r -- "unknown option ${1}" >&2

        return 2
        ;;
    esac

    shift 2
  done

  return 0
}

# Fails an exemption for a missing file, an unknown rule or no issue.
repo_rule_exemption() {
  local exemption rule_name
  local -a fields known_rules

  known_rules=("${(@f)$(list_rule_names)}")
  typeset -g CURRENT_FILE="${CONFIG_LABEL}"

  for exemption in "${EXEMPTIONS[@]}"; do
    fields=("${(@ps:\x1f:)exemption}")

    if ((${TARGETS[(Ie)${fields[1]}]} == 0)); then
      report 1 exemption "${fields[1]} isn't a file this checks"
    fi

    if [[ -z ${fields[6]} ]]; then
      report 1 exemption "${fields[1]} needs the issue that removes it"
    fi

    if ((${fields[4]:-0} > ${fields[5]:-0})); then
      report 1 exemption "${fields[1]} has its lines the wrong way round"
    fi

    for rule_name in "${(@s:,:)fields[3]}"; do
      if ((${known_rules[(Ie)${rule_name}]} == 0)); then
        report 1 exemption "${fields[1]} names no such rule: ${rule_name}"
      fi
    done
  done

  return 0
}
