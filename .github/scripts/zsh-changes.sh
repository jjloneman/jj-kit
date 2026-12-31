#!/usr/bin/env bash

# Prints `true` when anything that can affect `🐚 Zsh` changed between two
# commits, else `false`; see docs/decisions/zsh-lint-package.md.
#
# - Usage: `zsh-changes.sh <base> <head>`, two commits to compare.
#
# - Fails closed: a commit git can't read, or a path below that `<head>` no
#   longer has, is an error, never a `false`, which would skip a required
#   check.
#
# - Needs only git, and runs under macOS's bash 3.2 too. `zsh-changes.test.sh`,
#   beside it, runs it over fabricated repos.

set -euo pipefail

# The paths outside the root that the job reads or installs from, so a new one
# must be added here.
#
# - `packages/zsh-lint` counts whole, since the tests read its README and pack
#   the folder.
#
# - The install also reads the other packages' `package.json`, left out since
#   the Linux jobs run the same install, and a new dependency changes the
#   lockfile, which counts.
readonly NAMED_PATHS=(
  .github/scripts/zsh-changes.sh
  .github/workflows/actions.lock
  .github/workflows/ci.yml
  actions/setup
  packages/zsh-lint
)

# The root's own files but its Markdown: the job installs from the pnpm files,
# the packed linter holds `LICENSE`, and the linter finds files through
# `.gitignore`.
readonly ROOT_FILES=(':(glob)*' ':(exclude,glob)*.md')

if (($# != 2)); then
  echo "Usage: zsh-changes.sh <base> <head>" >&2
  exit 2
fi

base=$1
head=$2

# A path that's gone would match nothing, and so answer `false` for good.
for path in "${NAMED_PATHS[@]}"; do
  if ! git cat-file -e "${head}:${path}"; then
    echo "zsh-changes: ${head} has no ${path}; update NAMED_PATHS." >&2
    exit 1
  fi
done

# Exits 0 for no change and 1 for one; anything else is an error.
status=0

git diff --quiet "$base" "$head" -- "${ROOT_FILES[@]}" "${NAMED_PATHS[@]}" \
  || status=$?

case $status in
  0) echo false ;;
  1) echo true ;;
  *) exit "$status" ;;
esac
