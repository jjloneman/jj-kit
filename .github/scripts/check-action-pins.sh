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
#
# - `pinned-uses.agreement.test.ts`, in `jj-kit-eslint-plugin`, runs this and
#   the rule over one set of fixtures, and names where the two differ.

set -euo pipefail

# The `C` locale makes `A-Z` in the regexes below mean ASCII letters only, as
# the rule's `\w` does, rather than whatever a locale's collation puts between
# them, such as `é`.
export LC_ALL=C

# One segment of a pin's `<owner>/<repo>[/<path>]`, in the rule's characters.
readonly SEGMENT='[A-Za-z0-9_.-]+'

# A `<owner>/<repo>[/<path>]@<sha>` value, captured as repo and SHA.
readonly PIN="^($SEGMENT/$SEGMENT)(/$SEGMENT)*@([0-9a-f]{40})\$"

# A `.` or `..` segment, which the rule rejects, and which would send a path
# that climbs out of `repos/` to the API.
readonly DOT_SEGMENT='(^|/)\.\.?(/|@)'

# The comment after it, which `yq` reads without its `# `.
readonly TAG='^v[0-9]+\.[0-9]+\.[0-9]+$'

# The files to read, which `git ls-files` lists; `:(glob)` makes `*` stop at
# `/`, as ESLint's globs do, and `core.quotePath=false` lists a non-ASCII name
# as itself rather than quoted with octal escapes, which `yq` can't open.
mapfile -t files < <(git -c core.quotePath=false ls-files -- \
  ':(glob).github/**/*.yml' ':(glob).github/**/*.yaml' \
  ':(glob)action.yml' ':(glob)action.yaml' \
  ':(glob)actions/*/action.yml' ':(glob)actions/*/action.yaml')

if ((${#files[@]} == 0)); then
  echo "Checked 0 pins; no GitHub YAML is tracked."
  exit 0
fi

# One row per `uses:` value: its shape, line, file, value and line comment.
#
# - Read into a variable first, so `set -e` stops the script when `yq` can't
#   parse a file, rather than a process substitution hiding its exit code.
#
# - Selects mappings by `kind`, not `tag`, so a tag such as `!x` on a step
#   doesn't hide its `uses:`.
#
# - The shape is `<kind>:<style>`, such as `scalar:` for a plain scalar or
#   `scalar:folded`, in one field, since `read` merges empty tab-separated
#   fields and a plain scalar's style is empty.
#
# - Whitespace or a control character in the value becomes a space, so a
#   newline can't split the row and a NUL, which bash drops, can't join two
#   parts of the value; the pin regex then rejects it.
#
# - The comment is last, since it's the other field that can be empty.
rows=$(yq --no-doc '.. | select(kind == "map" and has("uses")) | .uses
  | [kind + ":" + style, line, filename, (tostring | sub("[\s\x00-\x1f]", " ")),
    line_comment] | @tsv' "${files[@]}")

failures=0
checked=0

while IFS=$'\t' read -r shape line file value comment; do
  # Skipped, since the ESLint rule judges their form and none has a SHA to
  # look up:
  #
  # - the blank line `yq` prints for a file with no `uses:`;
  #
  # - an alias, which the rule reports;
  #
  # - a mapping or a sequence, which GitHub never reads as `uses:`, so it's
  #   some other key, such as an input named `uses`;
  #
  # - a local path or a container image.
  case $shape in
    '' | alias:* | map:* | seq:*) continue ;;
  esac

  # Only a plain, quoted or tagged plain scalar's comment is on its own line.
  #
  # - A block scalar's comment sits on the line above its value, where `yq`
  #   still reads it as the line comment, but Renovate and the rule don't.
  #
  # - `yq` names any other style, such as a tagged quoted or block scalar's,
  #   `<unknown>`, so it fails closed rather than guess.
  case $shape in
    scalar: | scalar:double | scalar:single | scalar:tagged) is_readable=true ;;
    *) is_readable=false ;;
  esac

  case $value in
    ./* | docker://*) continue ;;
  esac

  # The pin is matched last, so `BASH_REMATCH` holds its groups after.
  if [[ $is_readable == false || $value =~ $DOT_SEGMENT ||
    ! $comment =~ $TAG || ! $value =~ $PIN ]]; then
    echo "::error file=$file,line=$line::can't read this pin; write it as uses: <owner>/<repo>@<sha> # vX.Y.Z." >&2
    failures=$((failures + 1))
    continue
  fi

  repo=${BASH_REMATCH[1]}
  sha=${BASH_REMATCH[3]}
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
