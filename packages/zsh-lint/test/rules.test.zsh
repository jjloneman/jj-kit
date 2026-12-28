#!/bin/zsh -f
emulate -R zsh
setopt no_short_loops no_unset pipe_fail typeset_silent \
  warn_create_global warn_nested_var
unset CDPATH
path=(/usr/bin /bin /usr/sbin /sbin)
hash -r

# Proves each lint rule catches its bad form and passes its good one.

typeset -gr PACKAGE_DIR="${0:A:h:h}"

source "${PACKAGE_DIR}/test/helpers.zsh"
source "${PACKAGE_DIR}/test/lint_helpers.zsh"

typeset -gr RULE_FIXTURES="${PACKAGE_DIR}/test/fixtures/rules"

# Prints the names in the first column of one of the README's tables.
list_readme_names() {
  if ((${#} != 1)); then
    print -r -- "list_readme_names needs a heading" >&2

    return 2
  fi

  local readme_line
  local -i is_inside=0

  while IFS= read -r readme_line; do
    if [[ ${readme_line} == "## "* ]]; then
      is_inside=0

      if [[ ${readme_line} == *"${1}" ]]; then
        is_inside=1
      fi
    elif [[ ${is_inside} == 1 && ${readme_line} == '| `'* ]]; then
      readme_line="${readme_line#| \`}"
      print -r -- "${readme_line%%\`*}"
    fi
  done < "${PACKAGE_DIR}/README.md"

  return 0
}

# Lints a fixture tree with its own config, or else the shared one, and checks
# that zsh printed no warning about a variable's scope.
run_fixture_lint() {
  if ((${#} != 1)); then
    print -r -- "run_fixture_lint needs a tree" >&2

    return 2
  fi

  if [[ -f ${1}/zsh-lint.config.zsh ]]; then
    run_lint --root "${1}"
  else
    run_lint --config "${FIXTURE_CONFIG}" --root "${1}"
  fi

  expect_missing "global" "created globally in function" "${LINT_OUTPUT}"
  expect_missing "scope" "set in enclosing scope" "${LINT_OUTPUT}"

  return 0
}

# Tests that every bad tree of a rule is scanned and caught.
#
# - Every tree stands alone, so an easy form can't hide a missed hard one.
test_bad_trees() {
  if ((${#} < 2)); then
    print -r -- "test_bad_trees needs a rule name and trees" >&2

    return 2
  fi

  local rule_name="${1}" tree_path

  shift

  for tree_path in "$@"; do
    test_case "catches ${tree_path:t}"

    # When - linting the tree on its own
    run_fixture_lint "${tree_path}"

    # Then - lint finds the rule's problem
    expect_equal "status" "1" "${LINT_STATUS}"
    expect_contains "finding" ": ${rule_name}: " "${LINT_OUTPUT}"
  done

  return 0
}

# Tests that every good tree of a rule is scanned, and passes the rule.
#
# - A good tree can hold other findings, but must have been checked.
test_good_trees() {
  if ((${#} < 2)); then
    print -r -- "test_good_trees needs a rule name and trees" >&2

    return 2
  fi

  local rule_name="${1}" tree_path

  shift

  for tree_path in "$@"; do
    test_case "passes ${tree_path:t}"

    # When - linting the tree on its own
    run_fixture_lint "${tree_path}"

    # Then - lint ran, and found nothing from the rule
    expect_missing "ran" "lint error" "${LINT_OUTPUT}"
    expect_equal "status is 0 or 1" "1" "$((LINT_STATUS <= 1))"
    expect_missing "finding" ": ${rule_name}: " "${LINT_OUTPUT}"
  done

  return 0
}

# Tests one rule's bad and good fixtures.
test_rule_fixture() {
  if ((${#} != 1)); then
    print -r -- "test_rule_fixture needs a rule name" >&2

    return 2
  fi

  local -a bad_trees good_trees
  local rule_root="${RULE_FIXTURES}/${1}"

  describe "jj-kit-zsh-lint, rule ${1}"
  test_case "has a bad tree and a good tree"

  # When - listing the rule's fixture trees
  bad_trees=("${rule_root}"/bad*(/N))
  good_trees=("${rule_root}"/good*(/N))

  # Then - there is at least one of each
  if ((${#bad_trees} == 0 || ${#good_trees} == 0)); then
    fail_check "trees" "${rule_root}"

    return 0
  fi

  test_bad_trees "${1}" "${bad_trees[@]}"
  test_good_trees "${1}" "${good_trees[@]}"

  return 0
}

# Tests that a rule's name is the same everywhere it's written.
test_rule_names_agree() {
  local -a fixture_names readme_names rule_names

  describe "jj-kit-zsh-lint, rule list"
  test_case "names the same rules as the fixtures and the README"

  # When - listing the rules, the fixture folders and the README's table
  rule_names=("${(@f)$("${LINT_COMMAND}" --root "${RULE_FIXTURES}" \
    --list-rules)}")
  fixture_names=("${RULE_FIXTURES}"/*(/N:t))
  readme_names=("${(@f)$(list_readme_names Rules)}")

  # Sort first, because (o) and (j) together in quotes join without sorting.
  fixture_names=("${(@o)fixture_names}")

  # Then - the three lists are the same, the README's order included
  expect_equal "fixtures" "${(j: :)rule_names}" "${(j: :)fixture_names}"
  expect_equal "README" "${(j: :)rule_names}" "${(j: :)readme_names}"

  return 0
}

# Tests that every setting has a row in the README.
test_setting_names_agree() {
  local -a readme_names setting_names

  describe "jj-kit-zsh-lint, setting list"
  test_case "names the same settings as the README"

  # When - listing the settings and the README's table
  setting_names=("${(@f)$("${LINT_COMMAND}" --list-settings)}")
  setting_names=("${(@)setting_names%% *}")
  readme_names=("${(@f)$(list_readme_names Settings)}")

  # Then - the two lists are the same, order included
  expect_equal "names" "${(j: :)setting_names}" "${(j: :)readme_names}"

  return 0
}

# Runs every test and reports the totals.
main() {
  local fixture_path

  test_rule_names_agree
  test_setting_names_agree

  for fixture_path in "${RULE_FIXTURES}"/*(/N); do
    test_rule_fixture "${fixture_path:t}"
  done

  finish_checks "rules"

  return "$?"
}

main "$@"
exit "$?"
