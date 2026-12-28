#!/bin/zsh -f
emulate -R zsh
setopt no_short_loops no_unset pipe_fail typeset_silent \
  warn_create_global warn_nested_var
unset CDPATH

# The package test needs the caller's own PATH to find pnpm.
typeset -gx CALLER_PATH="${CALLER_PATH:-${PATH}}"
path=(/usr/bin /bin /usr/sbin /sbin)
hash -r

# Proves the package holds what it needs, runs without Node, and stays fast.

typeset -gr PACKAGE_DIR="${0:A:h:h}"

source "${PACKAGE_DIR}/test/helpers.zsh"
source "${PACKAGE_DIR}/test/lint_helpers.zsh"

# How many lines the large generated file has.
typeset -gri LARGE_FILE_LINES=20000

# The most seconds it may take, which the old copy of each array for each line
# passed by minutes, and a busy machine shouldn't.
typeset -gri LARGE_FILE_SECONDS=240

# Tests that a file of many lines is checked in a reasonable time.
test_large_file() {
  local -i index started="${SECONDS}"
  local -a lines=()

  describe "jj-kit-zsh-lint, large files"
  test_case "finishes a file of ${LARGE_FILE_LINES} lines"

  # Given - a completion that long
  if ! reset_probe_root; then
    return 0
  fi

  for ((index = 1; index <= LARGE_FILE_LINES; index++)); do
    lines+=("print -r -- line-${index}")
  done

  write_probe_file zsh-lint.config.zsh "SOURCED_FILES=(lib/*)
DISABLED_RULES=(file_limit)"
  write_probe_file lib/_tool "#compdef tool"$'\n'"${(F)lines}"

  # When - linting it
  run_lint --root "${PROBE_ROOT}"

  # Then - it passes in time
  expect_equal "output" "" "${LINT_OUTPUT}"
  expect_equal "in time" "1" "$((SECONDS - started < LARGE_FILE_SECONDS))"
  print -r -- "linted ${LARGE_FILE_LINES} lines in $((SECONDS - started))s"

  return 0
}

# Tests that a command search that fails is an error, not a pass.
test_missing_command_search() {
  local lint_output

  describe "find_commands"
  test_case "exits 2 when its awk program can't run"

  # Given - a copy of the package without it, and a clean file
  if ! reset_probe_root; then
    return 0
  fi

  cp -R -- "${PACKAGE_DIR}/bin" "${PACKAGE_DIR}/lib" "${PROBE_ROOT}"
  rm -f -- "${PROBE_ROOT}/lib/find_commands.awk"
  write_probe_file repo/lib/mod.zsh "typeset -g READY=1"
  write_probe_file repo/zsh-lint.config.zsh "SOURCED_FILES=(lib/*)"

  # When - linting the file with the copy
  lint_output="$("${PROBE_ROOT}/bin/jj-kit-zsh-lint" --no-git \
    --root "${PROBE_ROOT}/repo" 2>&1)"

  # Then - the status is 2, and the error names what it looked for
  expect_equal "status" "2" "$?"
  expect_contains "error" "could not look for mktemp" "${lint_output}"

  return 0
}

# Tests that a missing file of the linter's own stops the run.
test_missing_lint_file() {
  local file_name

  describe "load_lint_file"

  for file_name in function_spans rules_banned; do
    test_case "exits 2 when ${file_name}.zsh is missing"

    # Given - a copy of the package without it
    if ! reset_probe_root; then
      return 0
    fi

    cp -R -- "${PACKAGE_DIR}/bin" "${PACKAGE_DIR}/lib" "${PROBE_ROOT}"
    rm -f -- "${PROBE_ROOT}/lib/${file_name}.zsh"

    # When - running the copy
    "${PROBE_ROOT}/bin/jj-kit-zsh-lint" --list-rules > /dev/null 2>&1

    # Then - the status is 2
    expect_equal "status" "2" "$?"
  done

  return 0
}

# Tests that the command refuses to run off macOS.
test_other_systems() {
  local system_output

  describe "jj-kit-zsh-lint, other systems"
  test_case "exits 2 with one line"

  # Given - a copy of the command that thinks it's on Linux
  if ! reset_probe_root; then
    return 0
  fi

  mkdir -p -- "${PROBE_ROOT}/bin"
  sed 's/^hash -r$/OSTYPE=linux-gnu/' "${LINT_COMMAND}" \
    > "${PROBE_ROOT}/bin/copy"

  # When - running it
  system_output="$(/bin/zsh -f "${PROBE_ROOT}/bin/copy" --help 2>&1)"

  # Then - it says why
  expect_equal "status" "2" "$?"
  expect_equal "output" "jj-kit-zsh-lint runs on macOS only, not linux-gnu" \
    "${system_output}"

  return 0
}

# Tests that the packed package holds the right files, and runs without Node.
test_packed_package() {
  local package_files
  local -a expected_files found_files

  describe "the packed package"
  test_case "holds the command, its files and nothing else"

  # Given - a scratch folder for the tarball
  if ! reset_probe_root; then
    return 0
  fi

  # When - packing it, and listing what's inside
  if ! unpack_package; then
    fail_check "pnpm pack" "it failed, or pnpm isn't on PATH"

    return 0
  fi

  package_files="$(find "${PROBE_ROOT}/package" -type f)"

  # Then - the files are the ones the command loads, and the docs
  expected_files=("${PACKAGE_DIR}"/lib/*(N.:t))
  expected_files=(
    LICENSE README.md bin/jj-kit-zsh-lint "${(@)expected_files/#/lib/}"
    package.json
  )
  found_files=("${(@f)package_files}")
  found_files=("${(@)found_files#"${PROBE_ROOT}/package/"}")
  found_files=("${(@)found_files:#CHANGELOG.md}")
  expected_files=("${(@o)expected_files}")
  found_files=("${(@o)found_files}")
  expect_equal "files" "${(F)expected_files}" "${(F)found_files}"

  return 0
}

# Tests that the packed command runs with no Node or pnpm in reach.
test_packed_package_alone() {
  local run_output

  describe "the packed package"
  test_case "runs with only the system's folders on PATH"

  # Given - the package, unpacked
  if ! reset_probe_root; then
    return 0
  fi

  if ! unpack_package; then
    fail_check "pnpm pack" "it failed, or pnpm isn't on PATH"

    return 0
  fi

  # When - running it with nothing else from here
  run_output="$(env -i PATH=/usr/bin:/bin \
    "${PROBE_ROOT}/package/bin/jj-kit-zsh-lint" --list-settings 2>&1)"

  # Then - it works
  expect_contains "output" "LINE_WIDTH_LIMIT count" "${run_output}"

  return 0
}

# Tests that the package passes its own lint.
test_self() {
  describe "jj-kit-zsh-lint, on its own package"
  test_case "finds nothing"

  # When - linting the package
  run_lint --root "${PACKAGE_DIR}"

  # Then - there is no output, and the status is 0
  expect_equal "output" "" "${LINT_OUTPUT}"
  expect_equal "status" "0" "${LINT_STATUS}"

  return 0
}

# Tests that the views folder is removed however the run ends.
test_views_are_removed() {
  local -a left_folders

  describe "finish_run"
  test_case "leaves no temporary folder"

  # Given - a temporary folder of its own, and a file to lint
  if ! reset_probe_root; then
    return 0
  fi

  write_probe_file temporary/keep ""
  write_probe_file root/zsh-lint.config.zsh "SOURCED_FILES=(lib/*)
LOCAL_RULE_FILES=(lib/mod.zsh)"
  write_probe_file root/lib/mod.zsh "exit 0"

  # When - a run stops partway
  TMPDIR="${PROBE_ROOT}/temporary" run_lint --root "${PROBE_ROOT}/root"

  # Then - it failed, and nothing is left
  left_folders=("${PROBE_ROOT}"/temporary/zsh-lint.*(N))
  expect_equal "status" "2" "${LINT_STATUS}"
  expect_equal "folders" "0" "${#left_folders}"

  return 0
}

# Packs the package into the scratch folder and unpacks it there.
#
# - pnpm comes from the caller's PATH, as nothing else here needs it.
unpack_package() {
  if ! PATH="${CALLER_PATH}" pnpm --dir "${PACKAGE_DIR}" pack \
    --out "${PROBE_ROOT}/package.tgz" > /dev/null 2>&1; then
    return 1
  fi

  tar -xzf "${PROBE_ROOT}/package.tgz" -C "${PROBE_ROOT}"

  return "$?"
}

# Runs every test and reports the totals.
main() {
  test_large_file
  test_missing_command_search
  test_missing_lint_file
  test_other_systems
  test_packed_package
  test_packed_package_alone
  test_self
  test_views_are_removed
  finish_checks "package"

  return "$?"
}

main "$@"
exit "$?"
