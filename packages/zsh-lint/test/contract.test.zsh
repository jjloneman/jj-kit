#!/bin/zsh -f
emulate -R zsh
setopt no_short_loops no_unset pipe_fail typeset_silent \
  warn_create_global warn_nested_var
unset CDPATH
path=(/usr/bin /bin /usr/sbin /sbin)
hash -r

# Proves a tool can use scan.zsh by itself, as the README says it can.

typeset -gr PACKAGE_DIR="${0:A:h:h}"

source "${PACKAGE_DIR}/test/helpers.zsh"
source "${PACKAGE_DIR}/test/lint_helpers.zsh"

# Tests that a tool can source scan.zsh alone, with no config loaded.
#
# - pam-duo-macos-updater's coverage tool reads a file's code this way, so what
#   this uses is the promise the README makes.
test_contract() {
  local contract_output

  describe "scan.zsh, by itself"
  test_case "gives a tool the code and statements of a file"

  # Given - a file with a comment and a continued line
  if ! reset_probe_root; then
    return 0
  fi

  write_probe_file mod.zsh $'# Why.\nprint "a\nb"\nprint one \\\n  two'

  # When - a tool sources it and loads the file, as only VIEW_DIR is set
  contract_output="$(VIEW_DIR="${PROBE_ROOT}" /bin/zsh -f -c '
    emulate -R zsh
    setopt no_unset warn_create_global warn_nested_var
    source "${1}/scan.zsh"
    load_views "${2}"
    print -r -- "${#CODE_LINES} ${STATEMENT_LINES[-1]} ${LINT_DIR}"
    trim_line "${STATEMENT_TEXTS[-1]}"
    print -r -- "${TRIMMED_LINE}"
    print -r -- "${(j:,:)TEXT_LINES}"
  ' probe "${PACKAGE_DIR}/lib" "${PROBE_ROOT}/mod.zsh" 2>&1)"

  # Then - it has the lines, the joined statement, the folder and the line that
  # starts in a quote
  expect_equal "output" "5 4 ${PACKAGE_DIR}/lib
print one    two
0,0,1,0,0" "${contract_output}"

  return 0
}

# Tests that a failed grep counts as an error, not as no findings.
test_contract_errors() {
  local contract_output

  describe "scan.zsh, by itself"
  test_case "counts a failed grep as an error"

  # When - reporting a pattern against a views folder that doesn't exist
  contract_output="$(
    source "${PACKAGE_DIR}/lib/scan.zsh"
    typeset -g VIEW_DIR=/nonexistent-lint-views
    report_pattern probe code "a" "message" 2> /dev/null
    print -r -- "${TOOL_ERROR_COUNT}"
  )"

  # Then - one tool error was counted
  expect_equal "tool errors" "1" "${contract_output}"

  return 0
}

# Runs every test and reports the totals.
main() {
  test_contract
  test_contract_errors
  finish_checks "contract"

  return "$?"
}

main "$@"
exit "$?"
