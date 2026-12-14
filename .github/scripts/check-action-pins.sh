#!/usr/bin/env bash

# Fails when a third-party `uses:` pin's SHA isn't the commit its `# vX.Y.Z`
# tag points to on that action's own repo.
#
# - One of jj-kit's own actions, `jjloneman/jj-kit/actions/<name>@<sha>`, or
#   reusable workflows, `jjloneman/jj-kit/.github/workflows/<name>.yml@<sha>`,
#   names its own `# <name>@<x.y.z>` tag instead, as the rule requires; any
#   other path in jj-kit's repo, in any case, fails, since the kit's Renovate
#   preset never updates it. jj-kit's workflows run its actions as
#   `$/actions/<name>`, and would call a reusable workflow of its own by
#   `./`, so only the agreement test below reads one.
#
# - How any pin is written, such as a tag or an anchor on its value or the
#   value on the next line, is the rule's to judge, as the kit's Renovate
#   preset and Renovate's github-actions manager read it: `yq` reads the
#   parsed value, and a line number to read the source by drifts after a U+2028
#   in a string.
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
# - Reads every `uses:` through `yq`, a real YAML parse, so it reads a pin in
#   any form, such as a quoted or tagged key, an anchored value, a value on the
#   next line, a flow mapping or CRLF endings, and leaves the form to the rule;
#   text inside a `run: |` block isn't a key, so it's left alone.
#   - `yq`'s `..` never reaches a `uses:` inside a mapping key, and reads an
#     alias key by its anchor's name, not by what the anchor marks, so it
#     misses `*u :` after `&u uses`; the rule reports both.
#
# - Fails closed: a third-party `uses:` it can't read as a pin, or a file
#   `yq` can't parse, is an error rather than a line it skips.
#
# - Skips an exact tag, `@vX.Y.Z` or a prefixed one such as `@verify/v0.5.1`,
#   in a workflow directly under `.github/workflows/` while
#   `.github/workflows/actions.lock` is tracked: the lockfile pins it, and the
#   `🔒 Actions lockfile` job checks it. A reusable workflow's tag isn't
#   skipped, since a lockfile doesn't pin it.
#
# - Tells a missing tag from a failed lookup: GitHub's 404 or 422 is a tag
#   that isn't there, and any other failure, such as a 5xx, a rate limit or
#   a network error, is tried again with a short backoff, then reported as a
#   lookup that failed, with `gh`'s error, rather than as a missing tag.
#
# - `pinned-uses.agreement.test.ts`, in `jj-kit-eslint-plugin`, runs this and
#   the rule over one set of fixtures, and names where the two differ;
#   `check-action-pins.test.ts`, beside it, checks the tag lookup.

set -euo pipefail

# The `C` locale makes `A-Z` in the regexes below mean ASCII letters only, as
# the rule's `\w` does, rather than whatever a locale's collation puts between
# them, such as `é`.
export LC_ALL=C

# One segment of a pin's `<owner>/<repo>[/<path>]`, in the rule's characters.
readonly SEGMENT='[A-Za-z0-9_.-]+'

# A `<owner>/<repo>[/<path>]@<sha>` value, captured as repo and SHA.
readonly PIN="^($SEGMENT/$SEGMENT)(/$SEGMENT)*@([0-9a-f]{40})\$"

# A `.` or `..` segment, in the path or a tag's prefix, which the rule
# rejects, and which would send a path that climbs out of `repos/` to the API.
readonly DOT_SEGMENT='(^|[/@])\.\.?(/|@)'

# The comment after it, which `yq` reads without its `# `.
readonly TAG='^v[0-9]+\.[0-9]+\.[0-9]+$'

# Any path in jj-kit's own repo, matched against a lowercased copy of the
# value, since the kit's Renovate preset turns the built-in manager off for
# each in any case.
readonly KIT_REPO='^jjloneman/jj-kit[/@]'

# One of jj-kit's own actions, with its name captured, in lowercase, as the
# kit's tags are, and in the characters the kit's Renovate preset reads.
readonly KIT_ACTION='^jjloneman/jj-kit/actions/([a-z0-9_-]+)@'

# One of jj-kit's own reusable workflows, `.github/workflows/<name>.yml`, its
# name captured as `KIT_ACTION`'s is, so `.yaml` or a nested path never
# matches; a pattern of its own, so the name stays the first group.
readonly KIT_WORKFLOW='^jjloneman/jj-kit/\.github/workflows/([a-z0-9_-]+)\.yml@'

# A kit action's or workflow's own tag, `<name>@<x.y.z>`, after `yq` drops the
# `# `; its name is compared with the path's apart, since an ERE has no
# backreference.
readonly KIT_TAG='^([A-Za-z0-9_-]+)@[0-9]+\.[0-9]+\.[0-9]+$'

# A `<owner>/<repo>[/<path>]@<tag>` value by an exact tag, or one with a
# prefix, such as `verify/v0.5.1`, which a lockfile pins.
readonly TAG_PIN="^$SEGMENT/$SEGMENT(/$SEGMENT)*@($SEGMENT/)?v[0-9]+\.[0-9]+\.[0-9]+\$"

# A reusable workflow's path, which a lockfile doesn't pin.
readonly REUSABLE_WORKFLOW='/\.github/workflows/[^/@]+@'

# A workflow GitHub runs, directly under `.github/workflows/`.
readonly WORKFLOW='^\.github/workflows/[^/]+\.ya?ml$'

# The media type that makes GitHub's commits endpoint answer with the bare
# SHA, so no `--jq` runs, which would fail on an HTML error body before `gh`
# names its status.
readonly SHA_MEDIA_TYPE='Accept: application/vnd.github.sha'

# `gh api`'s error line, `gh: <message> (HTTP <code>)`, or `gh: HTTP <code>`
# for a body with no message, with the code in the second or third group.
readonly HTTP_STATUS='^gh: (.* \(HTTP ([0-9]{3})\)|HTTP ([0-9]{3}))$'

# The statuses GitHub answers a tag or repo that doesn't exist with: 422 for
# a missing tag, 404 for a missing repo.
readonly MISSING_STATUS='^(404|422)$'

# The exit code `gh` gives an API or network error, the only failure tried
# again; another, such as 4 for no token, never passes on a retry.
readonly GH_API_ERROR=1

# How many times a lookup is tried before it's reported as failed: enough for
# a blip, such as the 503s that failed PR #150's CI on 2026-12-10.
readonly LOOKUP_TRIES=3

# The seconds to wait before the first retry, doubled before each after it.
readonly FIRST_RETRY_DELAY=2

# Looks up the commit a tag points to, trying again after a failure that may
# pass.
#
# - Sets `lookup_sha` to the commit, `lookup_error` to `gh`'s error line and
#   `lookup_tries` to how many times it ran `gh`.
#
# - Returns 0 when it found the tag, 1 when GitHub says the tag or the repo
#   doesn't exist, and 2 when the lookup failed.
#
# - Runs in the script's own shell, so its result reaches the globals; its
#   caller's `||` turns `set -e` off in it, so it checks each exit itself.
#
# - `gh` and `sleep` read `/dev/null`, so neither can read the rows the loop
#   below reads from its stdin.
#
# - `gh` runs with `GH_DEBUG` emptied, which turns its debug logs off, since
#   they put request lines and the error body on stderr, before its error.
look_up_tag() {
  local repo=$1
  local tag=$2
  local delay=$FIRST_RETRY_DELAY
  local exit_code
  local error_line
  local status

  lookup_tries=0

  while true; do
    lookup_tries=$((lookup_tries + 1))
    lookup_error=''
    exit_code=0
    lookup_sha=$(GH_DEBUG='' gh api -H "$SHA_MEDIA_TYPE" \
      "repos/$repo/commits/$tag" < /dev/null 2> "$error_file") \
      || exit_code=$?

    if ((exit_code == 0)); then
      return 0
    fi

    # The first `gh: ` line, since a hint such as a missing scope can follow
    # it, or else the first line, such as a network error's.
    while IFS= read -r error_line || [[ -n $error_line ]]; do
      error_line=${error_line//$'\r'/}

      if [[ $error_line == 'gh: '* ]]; then
        lookup_error=$error_line
        break
      fi

      if [[ -z $lookup_error ]]; then
        lookup_error=$error_line
      fi
    done < "$error_file"

    if [[ -z $lookup_error ]]; then
      lookup_error="gh exited $exit_code"
    fi

    status=''

    if [[ $lookup_error =~ $HTTP_STATUS ]]; then
      status=${BASH_REMATCH[2]}${BASH_REMATCH[3]}
    fi

    if [[ $status =~ $MISSING_STATUS ]]; then
      return 1
    fi

    if ((exit_code != GH_API_ERROR || lookup_tries == LOOKUP_TRIES)); then
      return 2
    fi

    echo "$repo $tag: $lookup_error; trying again in $delay seconds." >&2
    sleep "$delay" < /dev/null
    delay=$((delay * 2))
  done
}

# Whether a workflow lockfile is tracked, so a workflow's tag pins are its.
is_locked=false

if git ls-files --error-unmatch -- .github/workflows/actions.lock \
  > /dev/null 2>&1; then
  is_locked=true
fi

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

# Where `gh` writes its errors, made here rather than in `look_up_tag`, where
# `set -e` is off; the template names `TMPDIR`, which macOS's bare `mktemp`
# ignores.
error_file=$(mktemp "${TMPDIR:-/tmp}/check-action-pins.XXXXXX")
trap 'rm -f -- "$error_file"' EXIT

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
    ./* | \$/* | docker://*) continue ;;
  esac

  # Whether it's a path in jj-kit's repo, which the lockfile never lets
  # through, since the kit's Renovate preset turns its update off.
  is_kit=false

  if [[ ${value,,} =~ $KIT_REPO ]]; then
    is_kit=true
  fi

  is_lockable=false

  if [[ $is_locked == true && $file =~ $WORKFLOW ]]; then
    is_lockable=true
  fi

  if [[ $is_kit == false && $is_lockable == true && $is_readable == true &&
    ! $value =~ $DOT_SEGMENT && ! $value =~ $REUSABLE_WORKFLOW &&
    $value =~ $TAG_PIN ]]; then
    continue
  fi

  # Whether its comment is its tag: a kit action's or workflow's own
  # `<name>@<x.y.z>`, by the path's name, or a third-party `vX.Y.Z`.
  is_tagged=false

  if [[ $is_kit == true ]]; then
    if [[ $value =~ $KIT_ACTION || $value =~ $KIT_WORKFLOW ]]; then
      kit_name=${BASH_REMATCH[1]}

      if [[ $comment =~ $KIT_TAG && ${BASH_REMATCH[1]} == "$kit_name" ]]; then
        is_tagged=true
      fi
    fi
  elif [[ $comment =~ $TAG ]]; then
    is_tagged=true
  fi

  # The pin is matched last, so `BASH_REMATCH` holds its groups after.
  if [[ $is_readable == false || $value =~ $DOT_SEGMENT ||
    $is_tagged == false || ! $value =~ $PIN ]]; then
    if [[ $is_kit == true ]]; then
      echo "::error file=$file,line=$line::can't read this pin; write it as uses: jjloneman/jj-kit/actions/<name>@<sha> # <name>@<x.y.z>, or jjloneman/jj-kit/.github/workflows/<name>.yml@<sha> # <name>@<x.y.z> for a reusable workflow." >&2
    elif [[ $is_lockable == true ]]; then
      echo "::error file=$file,line=$line::can't read this pin; write it as uses: <owner>/<repo>@vX.Y.Z, which the lockfile pins, or <owner>/<repo>@<sha> # vX.Y.Z for a reusable workflow." >&2
    else
      echo "::error file=$file,line=$line::can't read this pin; write it as uses: <owner>/<repo>@<sha> # vX.Y.Z." >&2
    fi

    failures=$((failures + 1))
    continue
  fi

  repo=${BASH_REMATCH[1]}
  sha=${BASH_REMATCH[3]}
  tag=$comment
  checked=$((checked + 1))

  lookup_status=0
  look_up_tag "$repo" "$tag" || lookup_status=$?

  # `gh`'s error, with `%` escaped, since a workflow command reads it as the
  # start of an escape.
  gh_error=${lookup_error//[%]/%25}

  # A 404 names gh's line too, since GitHub also answers 404 for a repo the
  # token can't read.
  if ((lookup_status == 1)); then
    echo "::error file=$file,line=$line::$repo has no tag $tag ($gh_error)." >&2
    failures=$((failures + 1))
  elif ((lookup_status != 0)); then
    tries="$lookup_tries tries"

    if ((lookup_tries == 1)); then
      tries="1 try"
    fi

    echo "::error file=$file,line=$line::couldn't look up $repo $tag after $tries: $gh_error." >&2
    failures=$((failures + 1))
  elif [[ $lookup_sha != "$sha" ]]; then
    echo "::error file=$file,line=$line::$repo $tag is $lookup_sha, not $sha." >&2
    failures=$((failures + 1))
  fi
done <<< "$rows"

echo "Checked $checked pins; $failures don't match their tags, can't be read or couldn't be looked up."

if ((failures > 0)); then
  exit 1
fi
