#!/usr/bin/env bash

# Fails when a third-party `uses:` pin's SHA isn't the commit its `# vX.Y.Z`
# tag points to on that action's own repo.
#
# - ESLint's `jj-kit/pinned-uses` checks the pin's form; this checks its value,
#   which needs the network, so it runs in CI rather than in `pnpm lint`.
#
# - A well-formed SHA can still be the wrong one, copied from another tag or
#   repo, so the form check alone isn't enough.
#
# - Reads the tracked GitHub YAML `jj-kit/pinned-uses` lints, `.yml` or
#   `.yaml`: under `.github/`, a root `action.yml` and `actions/*/action.yml`.
#   It needs `gh` with a token in `GH_TOKEN`, and `yq` v4, which GitHub's
#   Ubuntu runners ship.
#
# - Reads every `uses:` through `yq`, a real YAML parse, so any form the rule
#   accepts is read the same way: a quoted or tagged key, an anchored value,
#   a value on the next line, a flow mapping, CRLF endings; text inside a
#   `run: |` block isn't a key, so it's left alone.
#
# - Fails closed: a third-party `uses:` it can't read as a pin, or a file
#   `yq` can't parse, is an error rather than a line it skips.

set -euo pipefail

# A `<owner>/<repo>[/<path>]@<sha>` value, captured as repo and SHA.
readonly PIN='^([^/[:space:]]+/[^/@[:space:]]+)[^@[:space:]]*@([0-9a-f]{40})$'

# The comment after it, which `yq` reads without its `# `.
readonly TAG='^v[0-9]+\.[0-9]+\.[0-9]+$'

# The files to read, which `git ls-files` lists; `:(glob)` makes `*` stop at
# `/`, as ESLint's globs do.
mapfile -t files < <(git ls-files -- ':(glob).github/**/*.yml' \
  ':(glob).github/**/*.yaml' ':(glob)action.yml' ':(glob)action.yaml' \
  ':(glob)actions/*/action.yml' ':(glob)actions/*/action.yaml')

if ((${#files[@]} == 0)); then
  echo "Checked 0 pins; no GitHub YAML is tracked."
  exit 0
fi

# One row per `uses:` value: its kind, line, file, value and line comment.
#
# - Read into a variable first, so `set -e` stops the script when `yq` can't
#   parse a file, rather than a process substitution hiding its exit code.
#
# - The comment is last, since `read` merges empty tab-separated fields and
#   it's the one that can be empty.
rows=$(yq --no-doc '.. | select(tag == "!!map" and has("uses")) | .uses
  | [kind, line, filename, (. | tostring), line_comment] | @tsv' "${files[@]}")

failures=0
checked=0

while IFS=$'\t' read -r kind line file value comment; do
  # `yq` prints a blank line for a file with no `uses:`; an alias is reported
  # by the ESLint rule; a local path or a digest-pinned image needs no SHA.
  if [[ -z $kind || $kind == alias || $value == ./* || $value == docker://* ]]; then
    continue
  fi

  # The tag is matched first, so `BASH_REMATCH` holds the pin's groups after.
  if [[ ! $comment =~ $TAG || ! $value =~ $PIN ]]; then
    echo "::error file=$file,line=$line::can't read this pin; write it as uses: <owner>/<repo>@<sha> # vX.Y.Z." >&2
    failures=$((failures + 1))
    continue
  fi

  repo=${BASH_REMATCH[1]}
  sha=${BASH_REMATCH[2]}
  tag=$comment
  checked=$((checked + 1))

  if ! actual=$(gh api "repos/$repo/commits/$tag" --jq .sha); then
    echo "::error file=$file,line=$line::$repo has no tag $tag." >&2
    failures=$((failures + 1))
  elif [[ $actual != "$sha" ]]; then
    echo "::error file=$file,line=$line::$repo $tag is $actual, not $sha." >&2
    failures=$((failures + 1))
  fi
done <<< "$rows"

echo "Checked $checked pins; $failures don't match their tags or can't be read."

if ((failures > 0)); then
  exit 1
fi
