# Lint runs and scratch folders for the tests.
#
# - Sourced by each test file, which sets PACKAGE_DIR first.

typeset -gr FIXTURE_CONFIG="${PACKAGE_DIR}/test/fixtures/zsh-lint.config.zsh"
typeset -gr LINT_COMMAND="${PACKAGE_DIR}/bin/jj-kit-zsh-lint"
typeset -g LINT_OUTPUT=""
typeset -gi LINT_STATUS=0

# The scratch folder of the running test file, which remove_probe_root removes.
typeset -g PROBE_ROOT=""

# Runs lint on a config's text and one zsh file, and checks what it says.
expect_config_result() {
  if ((${#} != 4)); then
    print -r -- "expect_config_result needs a name, text, status, output" >&2

    return 2
  fi

  # Given - a folder with one clean file and the config
  if ! reset_probe_root; then
    return 0
  fi

  write_probe_file lib/mod.zsh "typeset -g READY=1"
  write_probe_file zsh-lint.config.zsh "${2}"

  # When - linting it
  run_lint --root "${PROBE_ROOT}"

  # Then - the status and message match
  expect_equal "${1}, status" "${3}" "${LINT_STATUS}"
  expect_contains "${1}, output" "${4}" "${LINT_OUTPUT}"

  return 0
}

# Removes the scratch folder, if there is one.
remove_probe_root() {
  if [[ -n ${PROBE_ROOT} ]]; then
    chmod -R u+rwX "${PROBE_ROOT}"
    rm -rf -- "${PROBE_ROOT:?}"
    typeset -g PROBE_ROOT=""
  fi

  return 0
}

# Starts a scratch folder over, or fails the check that needed it.
reset_probe_root() {
  local probe_root template="${${TMPDIR:-/tmp}%/}/zsh-lint-test.XXXXXX"

  remove_probe_root

  if ! probe_root="$(mktemp -d "${template}")"; then
    fail_check "scratch folder" "mktemp failed"

    return 1
  fi

  typeset -g PROBE_ROOT="${probe_root:A}"

  return 0
}

# Runs lint with the arguments given, and records its output and status.
run_lint() {
  local lint_output
  local -i lint_status

  lint_output="$("${LINT_COMMAND}" "$@" 2>&1)"
  lint_status="$?"
  typeset -g LINT_OUTPUT="${lint_output}"
  typeset -gi LINT_STATUS="${lint_status}"

  return 0
}

# Writes a file in the scratch folder, making the folders it needs.
write_probe_file() {
  if ((${#} != 2)); then
    print -r -- "write_probe_file needs a path and text" >&2

    return 2
  fi

  if ! mkdir -p -- "${PROBE_ROOT}/${1:h}"; then
    fail_check "scratch file" "could not make ${1:h}"

    return 1
  fi

  print -r -- "${2}" > "${PROBE_ROOT}/${1}"

  return 0
}

# Cleans up however the test file ends.
trap remove_probe_root EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM
