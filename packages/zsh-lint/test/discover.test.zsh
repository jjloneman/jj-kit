#!/bin/zsh -f
emulate -R zsh
setopt no_short_loops no_unset pipe_fail typeset_silent \
  warn_create_global warn_nested_var
unset CDPATH
path=(/usr/bin /bin /usr/sbin /sbin)
hash -r

# Proves which files the command finds, in a repo and outside one.

typeset -gr PACKAGE_DIR="${0:A:h:h}"

source "${PACKAGE_DIR}/test/helpers.zsh"
source "${PACKAGE_DIR}/test/lint_helpers.zsh"

# Fills the scratch folder with a repo holding each odd kind of file.
make_probe_repo() {
  if ! reset_probe_root; then
    return 1
  fi

  write_probe_file zsh-lint.config.zsh "SOURCED_FILES=(lib/* packages/*/lib/*)"
  write_probe_file .gitignore "ignored/"
  write_probe_file lib/mod.zsh "typeset -g READY=1"
  write_probe_file "lib/with space.zsh" "typeset -g READY=1"
  write_probe_file $'lib/with\nnewline.zsh' "typeset -g READY=1"
  write_probe_file tools/run "#!/usr/bin/env zsh"
  write_probe_file tools/other "#!/bin/bash"
  write_probe_file completions/_tool "#compdef tool"
  write_probe_file .zshrc "READY=1"
  write_probe_file packages/one/lib/a.zsh "typeset -g READY=1"
  : > "${PROBE_ROOT}/empty"
  print -rn -- $'\x00\x01\xff#!/bin/zsh' > "${PROBE_ROOT}/binary"
  ln -s mod.zsh "${PROBE_ROOT}/lib/link.zsh"

  probe_git init
  probe_git add -A

  if ! probe_git commit -m probe; then
    fail_check "scratch repo" "git failed"

    return 1
  fi

  return 0
}

# Runs git in the scratch folder, away from the owner's own settings and hooks.
probe_git() {
  GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 git -C "${PROBE_ROOT}" \
    -c user.name=probe -c user.email=probe@example.com \
    -c init.defaultBranch=main "$@" > /dev/null 2>&1

  return "$?"
}

# Tests that a git failure isn't read as a folder outside any repo.
test_git_failure() {
  describe "list_files"
  test_case "exits 2 when git fails for another reason"

  # Given - a repo whose HEAD is a file git can't read as a repo's
  if ! make_probe_repo; then
    return 0
  fi

  print -r -- "[core" > "${PROBE_ROOT}/.git/config"

  # When - linting it
  run_lint --root "${PROBE_ROOT}"

  # Then - it stops, and names the way round it
  expect_equal "status" "2" "${LINT_STATUS}"
  expect_contains "message" "--no-git skips it" "${LINT_OUTPUT}"

  test_case "exits 2 when .git points at a folder that's gone"

  # Given - a worktree's link to a git folder that was removed
  rm -rf -- "${PROBE_ROOT:?}/.git"
  write_probe_file .git "gitdir: /nonexistent/worktree"

  # When - linting it
  run_lint --root "${PROBE_ROOT}"

  # Then - it stops, rather than walking past the ignore rules
  expect_equal "status" "2" "${LINT_STATUS}"
  expect_contains "message" "--no-git skips it" "${LINT_OUTPUT}"

  return 0
}

# Tests that a hook's git variables can't point the list at another repo.
test_inherited_git_variables() {
  local listed

  describe "list_files"
  test_case "ignores an inherited GIT_DIR"

  # Given - a repo, and a GIT_DIR naming another one
  if ! make_probe_repo; then
    return 0
  fi

  run_lint --list-files --root "${PROBE_ROOT}"
  listed="${LINT_OUTPUT}"

  # When - listing with it set
  export GIT_DIR="${PACKAGE_DIR:h:h}/.git" GIT_INDEX_FILE=/nonexistent-index
  run_lint --list-files --root "${PROBE_ROOT}"
  unset GIT_DIR GIT_INDEX_FILE

  # Then - the list is the same
  expect_equal "files" "${listed}" "${LINT_OUTPUT}"

  return 0
}

# Tests that names awk and zsh could read as something else are still checked.
test_odd_names() {
  describe "load_views"
  test_case "checks a file named like an assignment or an option"

  # Given - two such files at the root, with a finding in each
  if ! reset_probe_root; then
    return 0
  fi

  write_probe_file zsh-lint.config.zsh "SOURCED_FILES=(*.zsh)"
  write_probe_file a=b.zsh "echo one"
  write_probe_file ./-x.zsh "echo two"

  # When - linting them
  run_lint --root "${PROBE_ROOT}"

  # Then - both findings are there, and nothing else is
  expect_equal "output" "-x.zsh:1: no_echo: use print -r --
a=b.zsh:1: no_echo: use print -r --
2 findings" "${LINT_OUTPUT}"

  test_case "exits 2 when there's nothing to list"

  # When - listing a folder with no zsh in it
  rm -f -- "${PROBE_ROOT}/a=b.zsh" "${PROBE_ROOT}/-x.zsh"
  mv -- "${PROBE_ROOT}/zsh-lint.config.zsh" "${PROBE_ROOT}/other.cfg"
  run_lint --list-files --config "${PROBE_ROOT}/other.cfg" \
    --root "${PROBE_ROOT}"

  # Then - it says so, with no empty line first
  expect_equal "status" "2" "${LINT_STATUS}"
  expect_equal "output" "lint error: found no zsh files in ${PROBE_ROOT}
1 errors stopped lint checking" "${LINT_OUTPUT}"

  return 0
}

# Tests that a checkout and an export of the same commit list the same files.
test_same_list_in_an_export() {
  local expected listed

  describe "discover_targets"
  test_case "lists the zsh files of a repo"

  # Given - a repo with links, odd names, a binary and an empty file
  if ! make_probe_repo; then
    return 0
  fi

  expected=".zshrc
completions/_tool
lib/mod.zsh
lib/with\\nnewline.zsh
lib/with space.zsh
packages/one/lib/a.zsh
tools/run
zsh-lint.config.zsh"

  # When - listing it
  run_lint --list-files --root "${PROBE_ROOT}"
  listed="${LINT_OUTPUT}"

  # Then - only the zsh files are there, with no link
  expect_equal "files" "${expected}" "${listed}"

  test_case "lists the same files with no repo around them"

  # When - listing the same folder as an export, by the walk
  mv -- "${PROBE_ROOT}/.git" "${PROBE_ROOT}/not-git"
  rm -rf -- "${PROBE_ROOT:?}/not-git"
  run_lint --list-files --root "${PROBE_ROOT}"

  # Then - nothing differs
  expect_equal "files" "${listed}" "${LINT_OUTPUT}"

  return 0
}

# Tests that a subfolder of a repo still follows its ignore rules.
test_subfolder_of_a_repo() {
  describe "discover_targets"
  test_case "follows the repo's ignore rules from a subfolder"

  # Given - a package in the repo with an ignored, a new and a deleted file
  if ! make_probe_repo; then
    return 0
  fi

  write_probe_file packages/one/zsh-lint.config.zsh "SOURCED_FILES=(lib/*)"
  write_probe_file packages/one/lib/new.zsh "typeset -g READY=1"
  write_probe_file packages/one/ignored/b.zsh "typeset -g READY=1"
  rm -f -- "${PROBE_ROOT}/packages/one/lib/a.zsh"

  # When - listing the package
  run_lint --list-files --root "${PROBE_ROOT}/packages/one"

  # Then - only the new file and the config are there
  expect_equal "files" $'lib/new.zsh\nzsh-lint.config.zsh' "${LINT_OUTPUT}"

  test_case "walks past them with --no-git"

  # When - listing it without git
  run_lint --no-git --list-files --root "${PROBE_ROOT}/packages/one"

  # Then - the ignored file is there too
  expect_contains "ignored file" "ignored/b.zsh" "${LINT_OUTPUT}"

  return 0
}

# Tests that a file or folder nobody can read fails the run.
test_unreadable_files() {
  describe "jj-kit-zsh-lint, unreadable files"
  test_case "exits 2 for a zsh file, an unnamed file and an empty root"

  # Given - a folder with a file nobody can read
  if ! reset_probe_root; then
    return 0
  fi

  write_probe_file zsh-lint.config.zsh "SOURCED_FILES=(lib/*)"
  write_probe_file lib/mod.zsh "typeset -g READY=1"
  chmod 000 "${PROBE_ROOT}/lib/mod.zsh"

  # When/Then - it exits 2, as it does for a file of an unknown kind
  run_lint --root "${PROBE_ROOT}"
  expect_equal "zsh file" "2" "${LINT_STATUS}"
  mv -- "${PROBE_ROOT}/lib/mod.zsh" "${PROBE_ROOT}/unknown"
  run_lint --root "${PROBE_ROOT}"
  expect_equal "unknown file" "2" "${LINT_STATUS}"
  rm -f -- "${PROBE_ROOT}/unknown"
  run_lint --root "${PROBE_ROOT}"
  expect_contains "empty root" "found no zsh files" "${LINT_OUTPUT}"

  return 0
}

# Runs every test and reports the totals.
main() {
  test_git_failure
  test_inherited_git_variables
  test_odd_names
  test_same_list_in_an_export
  test_subfolder_of_a_repo
  test_unreadable_files
  finish_checks "discover"

  return "$?"
}

main "$@"
exit "$?"
