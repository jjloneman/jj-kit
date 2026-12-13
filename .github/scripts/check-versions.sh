#!/usr/bin/env bash

# Fails when a PR changes what a workspace package publishes or tags on merge,
# which only the version PR may do; see
# docs/decisions/version-change-check.md.
#
# - Usage: `check-versions.sh <base> <head>`, two commits to compare. CI's
#   `🔖 Versions` passes a PR's merge commit as `<head>` and its first parent,
#   the base tip GitHub merged onto, as `<base>`.
#
# - The packages are every `package.json` under a glob in either commit's
#   `pnpm-workspace.yaml` `packages`, read from each commit's tree, so the
#   check needs no checkout of either.
#   - Globs match as Changesets' `@manypkg/tools` matches them: `*` and `?`
#     within one path segment, `**` across any number of them, none
#     included, and `.` as the root.
#   - A glob with anything else, such as a negation, a brace, a bracket or a
#     `..` segment, which no glob here uses yet, fails, since matching it
#     wrong would skip a package silently.
#
# - Each package is matched by its `name`, so a folder renamed with its name
#   kept is the same package; then, on `<head>`:
#   - a name on both sides must keep its `version`, as JSON, so a version
#     added, removed or reformatted counts as a change;
#   - a name that was private must stay private, or its version publishes to
#     npm on merge; `private` is read as JavaScript reads it, as Changesets
#     does;
#   - a name new on `<head>`, a renamed package included, must be at `0.0.0`,
#     which `pack-release` holds back until a version PR bumps it, or have no
#     `version`, which Changesets skips;
#   - a removed package, or a manifest with no `name`, passes, since neither
#     publishes;
#   - a name listed twice fails, on `<head>` only, so a duplicate already on
#     the base never blocks the PR that removes it.
#
# - Fails closed: a manifest that isn't one JSON object, a
#   `pnpm-workspace.yaml` that won't parse, a glob it can't match, a
#   `version` that isn't a string, or no package at all on either side is an
#   error, never a pass, each reported as an `::error` annotation.
#
# - Needs git, `jq` 1.6 or later and `yq` v4, which GitHub's Ubuntu runners
#   ship, and runs under macOS's bash 3.2 too.
#   `check-versions.test.sh`, beside it, runs it over fabricated repos.

set -euo pipefail

# The script's own stdout, kept as fd 3, so `report` reaches the runner even
# from a function whose stdout a `$(…)` captures.
exec 3>&1

# The version a package has until its first version PR bumps it, which
# `pack-release` holds back; `UNRELEASED_VERSION` in its `publish-plan.ts`.
readonly UNRELEASED_VERSION=0.0.0

# Prints an error, as an annotation on the runner, which reads workflow
# commands from stdout, here fd 3, or on stderr elsewhere.
#
# - Escapes the values as GitHub's toolkit does, `%`, CR and LF everywhere,
#   and `:` and `,` in the `file` property too, since a package's name or
#   version comes from the PR.
#
# - $1: the file the error is about.
# - $2: the message.
report() {
  local file=$1 message=$2

  if [[ ${GITHUB_ACTIONS:-} == true ]]; then
    file=$(escape_data "$file")
    file=${file//:/%3A}
    file=${file//,/%2C}
    echo "::error file=${file}::$(escape_data "$message")" >&3
  else
    echo "check-versions: ${file}: ${message}" >&2
  fi
}

# Escapes `%`, CR and LF for a workflow command.
#
# - $1: the text.
escape_data() {
  local text=$1

  text=${text//%/%25}
  text=${text//$'\r'/%0D}
  text=${text//$'\n'/%0A}
  printf '%s' "$text"
}

# Prints the workspace globs in a commit's `pnpm-workspace.yaml` as a JSON
# array; fails when the file is missing, isn't YAML or has no list of globs.
#
# - $1: the commit.
read_globs() {
  local yaml globs

  if ! yaml=$(git show "$1:pnpm-workspace.yaml" 2> /dev/null); then
    report pnpm-workspace.yaml "There's no pnpm-workspace.yaml at $1."
    return 1
  fi

  if ! globs=$(yq -o=json -I=0 '.packages' <<< "$yaml" 2> /dev/null) \
    || ! jq -e 'type == "array" and length > 0 and all(type == "string")' \
      <<< "$globs" > /dev/null; then
    report pnpm-workspace.yaml "Its packages at $1 aren't a list of globs."
    return 1
  fi

  # Plain path characters, `*` and `?` only, and no `..` segment.
  if ! jq -e 'all(test("^[A-Za-z0-9._@/*?-]+$")
    and (split("/") | all(. != "..")))' <<< "$globs" > /dev/null; then
    report pnpm-workspace.yaml "It has a glob at $1 the check cannot match,\
 such as a negation, a brace, a bracket or a .. segment:\
 $(jq -c . <<< "$globs")."
    return 1
  fi

  printf '%s\n' "$globs"
}

# Prints the path of each `package.json` a workspace glob matches in a
# commit's tree, one a line.
#
# - A glob is matched one path segment at a time: `**` is any number of
#   folders, none included, so `packages/**` matches `packages` itself, and
#   `.` is the root.
#
# - `-z` prints each path as it is, never quoted, so a folder with a
#   non-ASCII name matches too; a path with a newline, which a line can't
#   hold, fails.
#
# - $1: the commit.
# - $2: the workspace globs, as a JSON array, each checked by `read_globs`.
list_manifests() {
  git ls-tree -r -z --name-only "$1" | jq -rRs --argjson globs "$2" '
    def pattern:
      split("/") | map(select(. != "." and . != ""))
      | map(if . == "**" then "(.*/)?" else
          gsub("\\."; "\\.") | gsub("\\*+"; "[^/]*") | gsub("\\?"; "[^/]")
          | . + "/"
        end)
      | "^\(join(""))package\\.json$";

    ($globs | map(pattern)) as $patterns
    | split("\u0000")[]
    | select(. as $path | any($patterns[]; . as $p | $path | test($p)))
    | if test("\n") then error("A path holds a newline: \(tojson)") else . end'
}

# Prints each workspace package in a commit as a JSON array of its path,
# name, version and whether it's private.
#
# - $1: the commit.
# - $2: the workspace globs, as a JSON array.
read_packages() {
  local rev=$1 globs=$2 paths path manifest
  local -a entries=()

  # Captured first, so a failed `git` or `jq` fails the check; a process
  # substitution's status is lost.
  if ! paths=$(list_manifests "$rev" "$globs"); then
    report pnpm-workspace.yaml "Couldn't list the package.json files its\
 globs match at ${rev}."
    return 1
  fi

  while IFS= read -r path; do
    if [[ -z $path ]]; then
      continue
    fi

    # Exactly one JSON object, so `null` or two values in one file fail.
    if ! manifest=$(git show "${rev}:${path}" | jq -cs --arg path "$path" '
      if length == 1 and (.[0] | type) == "object" then .[0] else
        error("not one object")
      end
      | {
        name,
        path: $path,
        private: (.private as $p
          | $p != null and $p != false and $p != 0 and $p != ""),
        version
      }' 2> /dev/null); then
      report "$path" "Its package.json at ${rev} isn't one JSON object."
      return 1
    fi

    entries+=("$manifest")
  done <<< "$paths"

  if ((${#entries[@]} == 0)); then
    report pnpm-workspace.yaml "No package.json matches its globs at ${rev}."
    return 1
  fi

  printf '%s\n' "${entries[@]}" | jq -cs .
}

if (($# != 2)); then
  echo "usage: check-versions.sh <base> <head>" >&2
  exit 2
fi

base=$1
head=$2
base_globs=$(read_globs "$base")
head_globs=$(read_globs "$head")
globs=$(jq -cn --argjson a "$base_globs" --argjson b "$head_globs" \
  '$a + $b | unique')
before=$(read_packages "$base" "$globs")
after=$(read_packages "$head" "$globs")

# Each rule's message, as `{file, message}` objects, one a line.
errors=$(jq -nc --argjson before "$before" --argjson after "$after" \
  --arg unreleased "$UNRELEASED_VERSION" '
  def named: map(select(.name | type == "string"));
  def duplicates: group_by(.name)[] | select(length > 1)
    | {file: .[1].path, message: "\(.[0].name) is also in \(.[0].path)."};
  def shown: tojson;
  def fix: "only the version PR may change it; revert it and add a changeset";

  ($before | named) as $old
  | ($after | named) as $new
  | ($old | INDEX(.name)) as $was
  | ($new | duplicates),
    ($new | unique_by(.name)[]
      | . as $now
      | $was[$now.name] as $then
      | {file: $now.path}
        + if ($now.version | type) as $t | $t != "string" and $t != "null"
          then
            {message: ("\($now.name) has a version that is not a string, "
              + "\($now.version | shown).")}
          elif $then == null then
            select($now.version != null and $now.version != $unreleased)
            | {message: ("\($now.name) is new at \($now.version | shown), "
                + "so it would publish or tag on merge; add it at "
                + "\($unreleased), and let a changeset release it.")}
          elif $now.version != $then.version then
            {message: ("\($now.name) changes its version from "
              + "\($then.version | shown) to \($now.version | shown): "
              + "\(fix).")}
          elif $then.private and ($now.private | not) then
            {message: ("\($now.name) is no longer private, so its version "
              + "would publish to npm on merge: \(fix).")}
          else
            empty
          end)
')

if [[ -n $errors ]]; then
  while IFS= read -r error; do
    report "$(jq -r .file <<< "$error")" "$(jq -r .message <<< "$error")"
  done <<< "$errors"

  exit 1
fi

count=$(jq length <<< "$after")
echo "Compared ${count} workspace packages: none publishes or tags on merge."
