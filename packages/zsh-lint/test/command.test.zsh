#!/bin/zsh -f
emulate -R zsh
setopt no_short_loops no_unset pipe_fail typeset_silent \
  warn_create_global warn_nested_var
unset CDPATH
path=(/usr/bin /bin /usr/sbin /sbin)
hash -r

# Proves what the command does with its arguments, config and exemptions.

typeset -gr PACKAGE_DIR="${0:A:h:h}"

source "${PACKAGE_DIR}/test/helpers.zsh"
source "${PACKAGE_DIR}/test/lint_helpers.zsh"

# A config that names the one folder these tests lint.
typeset -gr GOOD_CONFIG="SOURCED_FILES=(lib/*)"

# A file with an echo, constants sorted by case, and a bare status.
typeset -gr SETTINGS_PROBE='echo one
typeset -gr B_NAME=1
typeset -gr a_name=2
print -r -- "${?} $?"'

# Lints a file with an echo on lines 1 and 3 and a syntax error, exempted by
# the options given.
run_exempted_lint() {
  if ! reset_probe_root; then
    return 1
  fi

  write_probe_file lib/mod.zsh $'echo one\nprint two\necho three\nif'
  write_probe_file zsh-lint.config.zsh "${GOOD_CONFIG}
exempt lib/mod.zsh ${1} --issue https://example.com/1"
  run_lint --root "${PROBE_ROOT}"

  return 0
}

# Tests the arguments the command refuses, and the lists it prints.
test_arguments() {
  describe "jj-kit-zsh-lint, arguments"
  test_case "refuses an unknown one"

  # When - passing one it doesn't know
  run_lint --nope

  # Then - it says so with the usage
  expect_equal "status" "2" "${LINT_STATUS}"
  expect_contains "usage" "usage: jj-kit-zsh-lint" "${LINT_OUTPUT}"

  test_case "refuses --root with no folder, and a missing one"

  # When/Then - each exits 2
  run_lint --root
  expect_equal "no folder" "2" "${LINT_STATUS}"
  run_lint --root /nonexistent-lint-root
  expect_equal "missing folder" "2" "${LINT_STATUS}"

  test_case "prints the folder scan.zsh is in"

  # When - asking for it
  run_lint --lib-dir

  # Then - scan.zsh is there
  expect_equal "path" "${PACKAGE_DIR}/lib" "${LINT_OUTPUT}"

  return 0
}

# Tests that a config that didn't fully load never reads as a pass.
test_broken_configs() {
  describe "load_config"
  test_case "exits 2 for each way a config can go wrong"

  # When/Then - each broken config fails with its own message
  expect_config_result "exit" "${GOOD_CONFIG}; exit 0" 2 "stopped before"
  expect_config_result "return" "${GOOD_CONFIG}; return 0" 2 "stopped before"
  expect_config_result "heredoc" $'cat <<END > /dev/null\nx' 2 "zsh-lint.config"
  expect_config_result "syntax" "if" 2 "parse error"
  expect_config_result "unset variable" 'SHEBANG="${nope}"' 2 "nope"
  expect_config_result "mistyped command" "exmpt lib/mod.zsh" 2 "not found"
  expect_config_result "output" "print hello" 2 "hello"

  return 0
}

# Tests that a setting with a wrong name or value never falls back in silence.
test_broken_settings() {
  describe "load_config"
  test_case "exits 2 for each wrong setting"

  # When/Then - each fails with its own message
  expect_config_result "unknown setting" "LINE_LIMT=100" 2 \
    "unknown setting: LINE_LIMT"
  expect_config_result "the linter's own global" "USES_GIT=0" 2 \
    "unknown setting: USES_GIT"
  expect_config_result "read-only global" "typeset -r USES_GIT=0" 2 \
    "unknown setting: USES_GIT"
  expect_config_result "text for a number" "LINE_WIDTH_LIMIT=wide" 2 \
    "LINE_WIDTH_LIMIT takes numbers"
  expect_config_result "zero" "FILE_LINE_LIMIT=0" 2 "takes numbers"
  expect_config_result "list for one value" "SHEBANG=(a b)" 2 "takes one value"
  expect_config_result "one value for a list" "ENTRY_FILES=lib/*" 2 \
    "ENTRY_FILES takes a list"
  expect_config_result "bad flag" "SORT_IGNORES_CASE=yes" 2 "takes 0 or 1"
  expect_config_result "bad locale" "SORT_LOCALE=en_XX" 2 "takes a name locale"
  expect_config_result "bad map" "PER_FILE_LINE_LIMITS=(a b)" 2 "takes numbers"
  expect_config_result "unknown rule" "DISABLED_RULES=(nope)" 2 \
    "names no such rule: nope"

  return 0
}

# Tests that a config can't change the linter around it.
test_config_isolation() {
  describe "load_config"
  test_case "keeps a config's folder, options and traps out of the run"

  # When/Then - a config that changes them all still ends in a clean pass
  expect_config_result "side effects" "${GOOD_CONFIG}

if cd /; then
  setopt sh_word_split
  trap - EXIT
fi" 0 ""

  test_case "reads a setting declared with typeset"

  # When/Then - each form is in force, though the config runs in a function
  expect_config_result "typeset" "${GOOD_CONFIG}
typeset LINE_WIDTH_LIMIT=10" 1 "columns, over 10"
  expect_config_result "typeset -g" "${GOOD_CONFIG}
typeset -g LINE_WIDTH_LIMIT=10" 1 "columns, over 10"
  expect_config_result "export" "${GOOD_CONFIG}
export LINE_WIDTH_LIMIT=10" 1 "columns, over 10"
  expect_config_result "typeset -a" "typeset -a SOURCED_FILES=(lib/*)" 0 ""

  test_case "keeps globs as written"

  # When/Then - a glob that matches files here is still a pattern
  expect_config_result "globs" "SOURCED_FILES=(lib/*)" 0 ""

  return 0
}

# Tests that the caller's grep options can't change what the rules find.
test_environment() {
  describe "jj-kit-zsh-lint, environment"
  test_case "ignores an inherited GREP_OPTIONS"

  # Given - the option that would flip every match
  export GREP_OPTIONS=-v

  # When/Then - a clean file is still clean
  expect_config_result "clean file" "${GOOD_CONFIG}" 0 ""

  # Cleanup
  unset GREP_OPTIONS

  return 0
}

# Tests that exempt refuses what it can't read.
test_exempt_arguments() {
  local issue="--issue https://example.com/1"

  describe "exempt"
  test_case "exits 2 for a call it can't read"

  # When/Then - each fails with its own message
  expect_config_result "no file" "exempt --rules no_echo" 2 "needs a file"
  expect_config_result "no rules" "exempt lib/mod.zsh ${issue}" 2 \
    "needs --rules or --except"
  expect_config_result "both" \
    "exempt lib/mod.zsh --rules a --except b" 2 "and once"
  expect_config_result "no value" "exempt lib/mod.zsh --rules" 2 "needs a value"
  expect_config_result "bad lines" \
    "exempt lib/mod.zsh --rules no_echo --lines 5" 2 "takes two line numbers"
  expect_config_result "unknown option" "exempt lib/mod.zsh --why x" 2 \
    "unknown option --why"

  return 0
}

# Tests what each kind of exemption lets through.
test_exemptions() {
  describe "is_exempted"
  test_case "lets a named rule through"

  # When - exempting the file from one rule
  run_exempted_lint "--rules no_echo"

  # Then - only the other rule reports
  expect_missing "echo" "no_echo" "${LINT_OUTPUT}"
  expect_contains "syntax" "zsh_syntax" "${LINT_OUTPUT}"

  test_case "lets every rule but the named ones through"

  # When - exempting it from all but the syntax rule
  run_exempted_lint "--except zsh_syntax"

  # Then - only the syntax rule reports
  expect_equal "output" \
    $'lib/mod.zsh:1: zsh_syntax: zsh -n rejects this file\n1 findings' \
    "${LINT_OUTPUT}"

  test_case "covers only the lines it names"

  # When - exempting lines 2 to 4
  run_exempted_lint "--rules no_echo --lines 2-4"

  # Then - line 1 still reports, and line 3 doesn't
  expect_contains "line 1" "lib/mod.zsh:1: no_echo" "${LINT_OUTPUT}"
  expect_missing "line 3" "lib/mod.zsh:3: no_echo" "${LINT_OUTPUT}"

  return 0
}

# Tests that a finding prints its line and what it's about as the file has it.
test_finding_text() {
  describe "read_branch_pattern"
  test_case "keeps a letter whose last byte reads as a space"

  # When - linting that letter's branch out of order, and mktemp on line 7
  if reset_probe_root; then
    write_probe_file zsh-lint.config.zsh "${GOOD_CONFIG}"
    write_probe_file lib/mod.zsh \
      $'case a in\n  à) ;;\n  z) ;;\nesac\nx \\\n  y\nmktemp'
    run_lint --root "${PROBE_ROOT}"
  fi

  # Then - the letter is whole, and the statement over two lines shifts nothing
  expect_contains "letter" "z belongs before à" "${LINT_OUTPUT}"
  expect_contains "line" "zsh:7: mktemp_has_template" "${LINT_OUTPUT}"

  return 0
}

# Tests that a rule can be turned off, and that limits and sorting follow the
# config.
test_settings_apply() {
  describe "jj-kit-zsh-lint, settings"

  # Given - the file those settings read differently
  if ! reset_probe_root; then
    return 0
  fi

  write_probe_file lib/mod.zsh "${SETTINGS_PROBE}"

  test_case "uses the defaults"

  # When - linting with none of them set
  write_probe_file zsh-lint.config.zsh "${GOOD_CONFIG}"
  run_lint --root "${PROBE_ROOT}"

  # Then - the echo and the order are found, and a bare status isn't
  expect_contains "echo" "no_echo" "${LINT_OUTPUT}"
  expect_contains "order" "sorted_constants" "${LINT_OUTPUT}"
  expect_missing "bare status" "no_bare_variable" "${LINT_OUTPUT}"

  test_case "uses the config's"

  # When - turning each the other way
  write_probe_file zsh-lint.config.zsh "${GOOD_CONFIG}
DISABLED_RULES=(no_echo)
SORT_IGNORES_CASE=0
BRACES_SPECIAL_PARAMETERS=1
LINE_WIDTH_LIMIT=10"
  run_lint --root "${PROBE_ROOT}"

  # Then - each finding flips
  expect_missing "echo" "no_echo" "${LINT_OUTPUT}"
  expect_missing "order" "sorted_constants" "${LINT_OUTPUT}"
  expect_contains "bare status" "no_bare_variable" "${LINT_OUTPUT}"
  expect_contains "width" "columns, over 10" "${LINT_OUTPUT}"

  return 0
}

# Runs every test and reports the totals.
main() {
  test_arguments
  test_broken_configs
  test_broken_settings
  test_config_isolation
  test_environment
  test_exempt_arguments
  test_exemptions
  test_finding_text
  test_settings_apply
  finish_checks "command"

  return "$?"
}

main "$@"
exit "$?"
