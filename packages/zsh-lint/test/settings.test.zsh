#!/bin/zsh -f
emulate -R zsh
setopt no_short_loops no_unset pipe_fail typeset_silent \
  warn_create_global warn_nested_var
unset CDPATH
path=(/usr/bin /bin /usr/sbin /sbin)
hash -r

# Proves that the settings for file classes, headers and names each do their
# work.

typeset -gr PACKAGE_DIR="${0:A:h:h}"

source "${PACKAGE_DIR}/test/helpers.zsh"
source "${PACKAGE_DIR}/test/lint_helpers.zsh"

# A function of three lines, with a local whose name says nothing.
typeset -gr NAMES_PROBE='# Does it.
run_it() {
  local thing=1
}'

# A script with the shebang, no header and no execute bit.
typeset -gr SCRIPT_PROBE='#!/bin/zsh -f
print -r -- ready'

# Lints one file with the config given.
run_config_lint() {
  if ((${#} != 3)); then
    print -r -- "run_config_lint needs a path, its text and a config" >&2

    return 2
  fi

  if ! reset_probe_root; then
    return 1
  fi

  write_probe_file "${1}" "${2}"
  write_probe_file zsh-lint.config.zsh "${3}"
  run_lint --root "${PROBE_ROOT}"

  return 0
}

# Tests which parts of the header are needed, and how far down.
test_header_settings() {
  local config="ENTRY_FILES=(bin/*)" header=$'#!/bin/zsh -f\n\nhash -r'

  describe "rule_entry_header"
  test_case "needs only the parts HEADER_PARTS names"

  # When - asking for the one part the file has, then for one it lacks
  run_config_lint bin/tool "${header}" "${config}; HEADER_PARTS=('hash -r')"
  expect_missing "part it has" "entry_header" "${LINT_OUTPUT}"
  run_config_lint bin/tool "${header}" "${config}; HEADER_PARTS=(rehash)"

  # Then - only the one it lacks is found
  expect_contains "part it lacks" "the header needs: rehash" "${LINT_OUTPUT}"

  test_case "reads only the lines HEADER_DEPTH allows"

  # When - stopping one line above the part
  run_config_lint bin/tool "${header}" \
    "${config}; HEADER_PARTS=('hash -r'); HEADER_DEPTH=2"

  # Then - the part is missing
  expect_contains "too deep" "the header needs: hash -r" "${LINT_OUTPUT}"

  return 0
}

# Tests the limit on a function's lines and the names that say nothing.
test_name_and_length_settings() {
  local config="SOURCED_FILES=(lib/*)"

  describe "jj-kit-zsh-lint, settings"
  test_case "takes a function's limit and vague names from the config"

  # When - linting with the defaults, then with both set
  run_config_lint lib/mod.zsh "${NAMES_PROBE}" "${config}"
  expect_missing "default length" "function_limit" "${LINT_OUTPUT}"
  expect_missing "default names" "no_vague_names" "${LINT_OUTPUT}"
  run_config_lint lib/mod.zsh "${NAMES_PROBE}" \
    "${config}; FUNCTION_LINE_LIMIT=2; VAGUE_NAMES=(thing)"

  # Then - both are found
  expect_contains "length" "3 lines, over 2" "${LINT_OUTPUT}"
  expect_contains "names" "no_vague_names" "${LINT_OUTPUT}"

  return 0
}

# Tests what a file in SCRIPT_FILES needs, by default and when asked for more.
test_script_settings() {
  local config="SCRIPT_FILES=(tools/*)"

  describe "SCRIPT_FILES"
  test_case "needs a shebang, and by default nothing more"

  # When/Then - a script passes with one, and fails without
  run_config_lint tools/run.zsh "${SCRIPT_PROBE}" "${config}"
  expect_equal "with a shebang" "0" "${LINT_STATUS}"
  run_config_lint tools/run.zsh "print -r -- ready" "${config}"
  expect_contains "without" "the first line must be" "${LINT_OUTPUT}"

  test_case "needs what each setting asks for"

  # When/Then - each setting brings its own finding, and only that one
  run_config_lint tools/run.zsh "${SCRIPT_PROBE}" \
    "${config}; SCRIPT_NEEDS_EXECUTE_BIT=1"
  expect_contains "execute bit" "must be executable" "${LINT_OUTPUT}"
  expect_missing "no header asked" "entry_header" "${LINT_OUTPUT}"
  run_config_lint tools/run.zsh "${SCRIPT_PROBE}" \
    "${config}; SCRIPT_NEEDS_HEADER=1"
  expect_contains "header" "the header needs" "${LINT_OUTPUT}"
  expect_missing "no bit asked" "must be executable" "${LINT_OUTPUT}"

  return 0
}

# Runs every test and reports the totals.
main() {
  test_header_settings
  test_name_and_length_settings
  test_script_settings
  finish_checks "settings"

  return "$?"
}

main "$@"
exit "$?"
