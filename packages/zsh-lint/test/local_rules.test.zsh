#!/bin/zsh -f
emulate -R zsh
setopt no_short_loops no_unset pipe_fail typeset_silent \
  warn_create_global warn_nested_var
unset CDPATH
path=(/usr/bin /bin /usr/sbin /sbin)
hash -r

# Proves that a repo's own rule files run, and can't break the linter quietly.

typeset -gr PACKAGE_DIR="${0:A:h:h}"

source "${PACKAGE_DIR}/test/helpers.zsh"
source "${PACKAGE_DIR}/test/lint_helpers.zsh"

typeset -gr LOCAL_CONFIG="SOURCED_FILES=(lib/*)
LOCAL_RULE_FILES=(lib/rules.zsh)"

# A rule file with one rule, which finds a word.
typeset -gr LOCAL_RULE='# A local rule.

# Finds the word forbidden.
rule_no_forbidden() {
  report_pattern no_forbidden code "forbidden" "say something else"

  return 0
}'

# Lints a scratch folder holding a rule file, and checks what it says.
expect_rule_file_result() {
  if ((${#} != 4)); then
    print -r -- "expect_rule_file_result needs a name, text, status, output" >&2

    return 2
  fi

  # Given - a folder with the rule file and a config that names it
  if ! reset_probe_root; then
    return 0
  fi

  write_probe_file zsh-lint.config.zsh "${LOCAL_CONFIG}"
  write_probe_file lib/mod.zsh "forbidden one"
  write_probe_file lib/rules.zsh "${2}"

  # When - linting it
  run_lint --root "${PROBE_ROOT}"

  # Then - the status and message match
  expect_equal "${1}, status" "${3}" "${LINT_STATUS}"
  expect_contains "${1}, output" "${4}" "${LINT_OUTPUT}"

  return 0
}

# Tests that each way a rule file can go wrong exits 2.
test_broken_rule_files() {
  local newline=$'\n'

  describe "load_local_rule_file"
  test_case "exits 2 for each way a rule file can go wrong"

  # When/Then - each fails with its own message
  expect_rule_file_result "exit" "exit 0" 2 "stopped before it finished"
  expect_rule_file_result "exit in a rule" \
    "${LOCAL_RULE/return 0/exit 0}" 2 "stopped before it finished"
  expect_rule_file_result "return" "return 0${newline}${LOCAL_RULE}" 2 \
    "stopped before defining rule_no_forbidden"
  expect_rule_file_result "unset variable" 'print "${nope}"' 2 "nope"
  expect_rule_file_result "syntax" "if" 2 "parse error"
  expect_rule_file_result "redefined function" \
    "report() {${newline}  return 0${newline}}" 2 "redefines report"

  return 0
}

# Tests that a rule that fails while it runs never reads as a pass.
test_failing_rules() {
  describe "run_rule"
  test_case "exits 2 for a rule that fails"

  # When/Then - a mistyped helper is caught though the rule returns 0
  expect_rule_file_result "mistyped helper" \
    "${LOCAL_RULE/report_pattern/report_patern}" 2 \
    "rule_no_forbidden calls a command that doesn't exist"
  expect_rule_file_result "failed status" "${LOCAL_RULE/return 0/return 3}" 2 \
    "rule_no_forbidden failed with status 3"

  test_case "exits 2 for a missing command outside any rule"

  # When/Then - it's caught as the file loads
  expect_rule_file_result "in the file" $'nope_command\n'"${LOCAL_RULE}" 2 \
    "lib/rules.zsh calls a command that doesn't exist"

  return 0
}

# Tests that a missing rule file exits 2.
test_missing_rule_file() {
  describe "load_local_rule_file"
  test_case "exits 2 when the file is missing"

  # When/Then - naming a file that isn't there
  expect_config_result "missing" "LOCAL_RULE_FILES=(gone.zsh)" 2 \
    "no such local rule file: gone.zsh"

  return 0
}

# Tests that a signal ends a run with its own status and no other output.
#
# - A rule sends it, so the traps are set and it always lands in a function,
#   where a plain assignment to a global would print a warning.
test_signals() {
  local signal_name
  local -A signal_statuses=(HUP 129 INT 130 TERM 143)

  describe "set_lint_traps"

  for signal_name in "${(@ko)signal_statuses}"; do
    test_case "ends quietly on ${signal_name}"

    # When/Then - the status is the signal's
    expect_rule_file_result "signal" \
      "${LOCAL_RULE/return 0/kill -${signal_name} "\${\$}"}" \
      "${signal_statuses[${signal_name}]}" ""

    # And - the rule's own finding is all it printed
    expect_equal "output" "lib/mod.zsh:1: no_forbidden: say something else" \
      "${LINT_OUTPUT}"
  done

  return 0
}

# Tests that a local rule runs, is listed, and can't change the run around it.
test_working_rule_file() {
  describe "load_local_rules"
  test_case "runs a local rule"

  # When/Then - the rule reports like any other
  expect_rule_file_result "finding" "${LOCAL_RULE}" 1 \
    "lib/mod.zsh:1: no_forbidden: say something else"

  test_case "puts back the folder and options a rule file changes"

  # When/Then - the rule still runs on the right files
  expect_rule_file_result "side effects" "if cd /; then
  setopt sh_word_split
fi

${LOCAL_RULE}" 1 "lib/mod.zsh:1: no_forbidden"

  test_case "marks it in the list"

  # When - listing the rules
  run_lint --list-rules --root "${PROBE_ROOT}"

  # Then - only the local one is marked
  expect_contains "local rule" "no_forbidden (local)" "${LINT_OUTPUT}"
  expect_missing "package rule" "no_echo (local)" "${LINT_OUTPUT}"

  return 0
}

# Runs every test and reports the totals.
main() {
  test_broken_rule_files
  test_failing_rules
  test_missing_rule_file
  test_signals
  test_working_rule_file
  finish_checks "local rules"

  return "$?"
}

main "$@"
exit "$?"
