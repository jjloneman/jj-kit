#!/usr/bin/env bash

# Runs `zsh-changes.sh` over a fabricated repo, one case each, and fails when
# any case's exit status or answer isn't what it expects.
#
# - Run by `pnpm check` and CI's `🧪 Tests`; needs only git.

set -euo pipefail

# The fabricated repo ignores the caller's git setup, such as a global signing
# key or a hook's `GIT_DIR`, and carries its own identity, which a runner lacks.
unset GIT_DIR GIT_INDEX_FILE GIT_WORK_TREE GIT_OBJECT_DIRECTORY
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
export GIT_AUTHOR_NAME=Test GIT_AUTHOR_EMAIL=test@example.com
export GIT_COMMITTER_NAME=Test GIT_COMMITTER_EMAIL=test@example.com

script="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" > /dev/null && pwd)"
script+=/zsh-changes.sh
work=$(mktemp -d "${TMPDIR:-/tmp}/zsh-changes.XXXXXX")
trap 'rm -rf -- "$work"' EXIT
failures=0

# Checks the script's exit status and what it prints on stdout.
#
# - $1: the case's name.
# - $2: the expected exit status.
# - $3: the expected output.
# - $4 and on: the script's arguments.
expect() {
  local name=$1 status=$2 answer=$3 output actual=0

  shift 3
  output=$(bash "$script" "$@" 2> /dev/null) || actual=$?

  if [[ $actual == "$status" && $output == "$answer" ]]; then
    echo "ok - ${name}"
  else
    echo "not ok - ${name}: exit ${actual} and \"${output}\"," \
      "expected ${status} and \"${answer}\""

    failures=$((failures + 1))
  fi
}

# Commits a line added to each file on top of the base, making the files that
# don't exist, and checks the script's answer.
#
# - $1: the case's name.
# - $2: the expected answer.
# - $3 and on: the files.
expect_edit() {
  local name=$1 answer=$2 file

  shift 2
  git checkout -q --detach "$base"

  for file in "$@"; do
    mkdir -p -- "$(dirname -- "$file")"
    echo changed >> "$file"
  done

  git add -A
  git commit -qm edit
  expect "$name" 0 "$answer" "$base" HEAD
}

cd -- "$work"
git init -q .

for file in .github/scripts/zsh-changes.sh .github/workflows/actions.lock \
  .github/workflows/ci.yml .gitignore LICENSE README.md \
  actions/setup/action.yml packages/other/package.json \
  packages/zsh-lint/README.md packages/zsh-lint/lib/scan.zsh \
  pnpm-lock.yaml; do
  mkdir -p -- "$(dirname -- "$file")"
  echo base > "$file"
done

git add -A
git commit -qm base
base=$(git rev-parse HEAD)

expect "nothing changes" 0 false "$base" "$base"
expect_edit "the root's Markdown" false README.md NEW.md
expect_edit "docs" false docs/decisions/a.md

expect_edit "another package" false packages/other/package.json \
  packages/other/LICENSE

expect_edit "another action" false actions/other/action.yml
expect_edit "another workflow" false .github/workflows/release.yml

expect_edit "the linter's source" true packages/zsh-lint/lib/scan.zsh
expect_edit "the linter's README" true packages/zsh-lint/README.md
expect_edit "a new file with an odd name" true 'packages/zsh-lint/é 🐚.zsh'
expect_edit "the setup action" true actions/setup/action.yml
expect_edit "ci.yml" true .github/workflows/ci.yml
expect_edit "the workflow lockfile" true .github/workflows/actions.lock
expect_edit "the script itself" true .github/scripts/zsh-changes.sh
expect_edit "the pnpm lockfile" true pnpm-lock.yaml
expect_edit "LICENSE" true LICENSE
expect_edit ".gitignore" true .gitignore
expect_edit "a new root file" true .npmrc
expect_edit "one path that counts among others" true README.md docs/a.md LICENSE

git checkout -q --detach "$base"
git mv packages/zsh-lint/lib/scan.zsh packages/other/scan.zsh
git commit -qm move
expect "a file moved out of the linter" 0 true "$base" HEAD

git checkout -q --detach "$base"
echo changed >> packages/zsh-lint/lib/scan.zsh
git commit -qam first
echo changed >> README.md
git commit -qam second
expect "an earlier commit of several" 0 true "$base" HEAD

git checkout -q --detach "$base"
git mv packages/zsh-lint packages/zsh-check
git commit -qm rename
expect "a named path is gone" 1 "" "$base" HEAD

expect "an all-zero base" 128 "" 0000000000000000000000000000000000000000 \
  "$base"

expect "an empty base" 128 "" "" "$base"
expect "a wrong argument count" 2 "" "$base"

if ((failures > 0)); then
  echo "${failures} case(s) failed."
  exit 1
fi
