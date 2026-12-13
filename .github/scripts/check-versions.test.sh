#!/usr/bin/env bash

# Runs `check-versions.sh` over fabricated repos, one case each, and fails
# when any case's exit status or message isn't what it expects.
#
# - Each case starts from the same base commit, two packages and one action,
#   commits its change on top, and checks the script's verdict on the two.
#
# - Run by `pnpm check` and CI's `🧪 Tests`; needs git, `jq` and `yq` v4.

set -euo pipefail

# The fabricated repos ignore the caller's git setup, such as a global
# signing key or a hook's `GIT_DIR`, and carry their own identity, which a
# runner lacks.
unset GIT_DIR GIT_INDEX_FILE GIT_WORK_TREE GIT_OBJECT_DIRECTORY
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
export GIT_AUTHOR_NAME=Test GIT_AUTHOR_EMAIL=test@example.com
export GIT_COMMITTER_NAME=Test GIT_COMMITTER_EMAIL=test@example.com

script="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" > /dev/null && pwd)"
script+=/check-versions.sh
work=$(mktemp -d "${TMPDIR:-/tmp}/check-versions.XXXXXX")
trap 'rm -rf -- "$work"' EXIT
failures=0

# Writes a file in the case's repo, making its folders.
#
# - $1: the path, from the repo's top.
# - $2: the content.
put() {
  mkdir -p -- "$(dirname -- "$1")"
  printf '%s\n' "$2" > "$1"
}

# Writes a package.json with a name, a version and optional extra fields.
#
# - $1: the folder.
# - $2: the name.
# - $3: the version.
# - $4: extra JSON fields, such as `"private": true`, or empty.
manifest() {
  put "$1/package.json" "{\"name\": \"$2\", \"version\": \"$3\"${4:+, $4}}"
}

# Makes a fresh repo holding the base commit, and moves into it.
#
# - $1: the case's name, which names its folder.
base_repo() {
  local repo="${work}/$1"

  mkdir -p -- "$repo"
  cd -- "$repo"
  git init -q .
  put pnpm-workspace.yaml $'packages:\n  - actions/*\n  - packages/*'
  put package.json '{"name": "root", "private": true}'
  manifest packages/a @scope/a 1.0.0
  manifest packages/b @scope/b 0.2.0
  manifest actions/x x 0.1.0 '"private": true'
  git add -A
  git commit -qm base
}

# Commits the case's change and checks the script's verdict on it.
#
# - $1: the case's name.
# - $2: the expected exit status.
# - $3: a fixed string the output must hold, or empty.
expect() {
  local name=$1 status=$2 needle=$3 output actual=0

  git add -A
  git commit -qm head --allow-empty
  output=$(bash "$script" HEAD~1 HEAD 2>&1) || actual=$?

  if [[ $actual != "$status" ]]; then
    echo "not ok - ${name}: exit ${actual}, expected ${status}"
    printf '%s\n' "$output" | sed 's/^/    /'
    failures=$((failures + 1))
  elif [[ -n $needle && $output != *"$needle"* ]]; then
    echo "not ok - ${name}: output lacks \"${needle}\""
    printf '%s\n' "$output" | sed 's/^/    /'
    failures=$((failures + 1))
  else
    echo "ok - ${name}"
  fi

  cd -- "$work"
}

base_repo unchanged
expect "nothing changes" 0 "Compared 3 workspace packages"

base_repo other-field
manifest packages/a @scope/a 1.0.0 '"description": "A."'
expect "a field other than the version changes" 0 ""

base_repo bump-package
manifest packages/a @scope/a 1.1.0
expect "a package's version changes" 1 \
  '@scope/a changes its version from "1.0.0" to "1.1.0"'

base_repo bump-action
manifest actions/x x 0.2.0 '"private": true'
expect "a private action's version changes" 1 \
  'x changes its version from "0.1.0" to "0.2.0"'

base_repo drop-version
put packages/b/package.json '{"name": "@scope/b"}'
expect "a version is removed" 1 'from "0.2.0" to null'

base_repo reformat-version
manifest packages/a @scope/a 'v1.0.0'
expect "a version is reformatted" 1 'from "1.0.0" to "v1.0.0"'

base_repo to-unreleased
manifest packages/a @scope/a 0.0.0
expect "a version goes back to 0.0.0" 1 'from "1.0.0" to "0.0.0"'

base_repo number-version
put packages/a/package.json '{"name": "@scope/a", "version": 1}'
expect "a version is a number" 1 "has a version that is not a string, 1."

base_repo add-version
put packages/c/package.json '{"name": "@scope/c"}'
git add -A
git commit -qm versionless
manifest packages/c @scope/c 1.0.0
expect "a version is added to a versionless package" 1 \
  'from null to "1.0.0"'

base_repo new-unreleased
manifest packages/c @scope/c 0.0.0
expect "a new package is at 0.0.0" 0 ""

base_repo new-versionless
put packages/c/package.json '{"name": "@scope/c"}'
expect "a new package has no version" 0 ""

base_repo non-ascii
manifest packages/café @scope/cafe 1.0.0
expect "a new package's folder has a non-ASCII name" 1 \
  '@scope/cafe is new at "1.0.0"'

base_repo new-released
manifest packages/c @scope/c 0.1.0
expect "a new package is at another version" 1 '@scope/c is new at "0.1.0"'

base_repo new-action
manifest actions/y y 1.0.0 '"private": true'
expect "a new private action is at another version" 1 'y is new at "1.0.0"'

base_repo move-folder
git mv packages/a packages/renamed
expect "a folder is renamed with its name kept" 0 ""

base_repo rename-package
manifest packages/a @scope/renamed 1.0.0
expect "a package is renamed at its version" 1 \
  '@scope/renamed is new at "1.0.0"'

base_repo remove-package
git rm -rq packages/b
expect "a package is removed" 0 ""

base_repo go-public
manifest actions/x x 0.1.0
expect "a private package goes public" 1 "x is no longer private"

base_repo private-false
manifest actions/x x 0.1.0 '"private": false'
expect "a private package sets private to false" 1 "x is no longer private"

base_repo private-string
manifest actions/x x 0.1.0 '"private": "true"'
expect "private as a truthy string stays private" 0 ""

base_repo go-private
manifest packages/a @scope/a 1.0.0 '"private": true'
expect "a public package goes private" 0 ""

base_repo duplicate
manifest packages/c @scope/a 0.0.0
expect "a name is listed twice" 1 "@scope/a is also in packages/a"

base_repo base-duplicate
manifest packages/c @scope/a 1.0.0
git add -A
git commit -qm duplicate
git rm -rq packages/c
expect "a duplicate on the base is removed" 0 ""

base_repo private-zero
manifest actions/x x 0.1.0 '"private": 0'
expect "private as 0 is public" 1 "x is no longer private"

base_repo private-empty
manifest actions/x x 0.1.0 '"private": ""'
expect "private as an empty string is public" 1 "x is no longer private"

base_repo null-manifest
put packages/a/package.json null
expect "a manifest is null" 1 "isn't one JSON object"

base_repo two-values
put packages/a/package.json '{"name": "@scope/a", "version": "1.0.0"} {}'
expect "a manifest holds two JSON values" 1 "isn't one JSON object"

base_repo no-name
put packages/c/package.json '{"version": "3.0.0"}'
expect "a manifest has no name" 0 ""

base_repo nested
manifest packages/a/test/fixture fixture 9.9.9
expect "a nested package.json the globs don't match" 0 ""

base_repo bad-json
put packages/a/package.json '{"name": '
expect "a manifest isn't JSON" 1 "isn't one JSON object"

base_repo not-object
put packages/a/package.json '[1, 2]'
expect "a manifest is JSON but not an object" 1 "isn't one JSON object"

base_repo globstar
put pnpm-workspace.yaml $'packages:\n  - actions/*\n  - packages/**'
manifest packages/group/inner @scope/inner 2.0.0
expect "a ** glob reaches a nested package" 1 '@scope/inner is new at "2.0.0"'

base_repo globstar-self
put pnpm-workspace.yaml $'packages:\n  - actions/*\n  - packages/**'
manifest packages @scope/top 1.0.0
expect "a ** glob reaches the folder it names" 1 '@scope/top is new at "1.0.0"'

base_repo globstar-middle
put pnpm-workspace.yaml $'packages:\n  - packages/*\n  - tools/**/t'
manifest tools/t @scope/t 1.0.0
expect "a ** glob between segments matches none" 1 '@scope/t is new at "1.0.0"'

base_repo root-glob
put pnpm-workspace.yaml $'packages:\n  - .\n  - actions/*\n  - packages/*'
put package.json '{"name": "root", "private": true, "version": "1.0.0"}'
expect "a . glob reaches the root" 1 'root changes its version from null'

base_repo question-glob
put pnpm-workspace.yaml $'packages:\n  - actions/?\n  - packages/*'
git add -A
git commit -qm question
manifest actions/x x 0.2.0 '"private": true'
expect "a ? glob matches one character" 1 'x changes its version'

base_repo question-glob-two
put pnpm-workspace.yaml $'packages:\n  - actions/?\n  - packages/*'
git add -A
git commit -qm question
manifest actions/yy yy 1.0.0 '"private": true'
expect "a ? glob doesn't match two characters" 0 ""

base_repo dot-literal
put pnpm-workspace.yaml $'packages:\n  - actions/*\n  - packages/*\n  - a.b/*'
manifest aXb/c @scope/c 1.0.0
expect "a . in a glob is literal" 0 ""

base_repo parent-glob
put pnpm-workspace.yaml $'packages:\n  - ../packages/*\n  - actions/*'
expect "a .. glob" 1 "the check cannot match"

base_repo newline-path
manifest $'packages/new\nline' @scope/n 0.0.0
expect "a path holds a newline" 1 "Couldn't list the package.json files"

base_repo dot-slash
put pnpm-workspace.yaml $'packages:\n  - ./actions/*\n  - packages/*/'
manifest packages/a @scope/a 1.0.1
expect "a glob written with ./ and a trailing /" 1 "@scope/a changes"

base_repo new-glob
put pnpm-workspace.yaml $'packages:\n  - actions/*\n  - packages/*\n  - tools/*'
manifest tools/t @scope/t 1.0.0
expect "a new glob brings a released package" 1 '@scope/t is new at "1.0.0"'

base_repo move-between-globs
put pnpm-workspace.yaml $'packages:\n  - actions/*\n  - tools/*'
mkdir tools && git mv packages/a tools/a
git rm -rq packages/b
expect "a package moves to a glob only the PR has" 0 ""

base_repo negated
put pnpm-workspace.yaml $'packages:\n  - packages/*\n  - "!packages/b"'
expect "a negated glob" 1 "the check cannot match"

base_repo braces
put pnpm-workspace.yaml $'packages:\n  - "{actions,packages}/*"'
expect "a brace glob" 1 "the check cannot match"

base_repo extglob
put pnpm-workspace.yaml $'packages:\n  - "@(actions|packages)/*"'
expect "an extglob" 1 "the check cannot match"

base_repo not-globs
put pnpm-workspace.yaml $'packages:\n  a: b'
expect "packages isn't a list" 1 "aren't a list of globs"

base_repo empty-globs
put pnpm-workspace.yaml 'packages: []'
expect "packages is empty" 1 "aren't a list of globs"

base_repo head-elsewhere
put pnpm-workspace.yaml $'packages:\n  - nowhere/*'
expect "the PR's globs match nothing, the base's still do" 0 ""

base_repo no-packages
put pnpm-workspace.yaml $'packages:\n  - nowhere/*'
git add -A
git commit -qm elsewhere
expect "no package matches on either side" 1 \
  "No package.json matches its globs"

base_repo symlink
rm packages/a/package.json
ln -s ../b/package.json packages/a/package.json
expect "a package.json is a symlink" 1 "isn't one JSON object"

base_repo no-workspace
git rm -q pnpm-workspace.yaml
expect "pnpm-workspace.yaml is missing" 1 "There's no pnpm-workspace.yaml"

base_repo annotation
manifest packages/z,y:x @scope/a 0.0.0
put packages/a/package.json $'{"name": "@scope/a", "version": "1%\\n::x"}'
put packages/n/package.json $'{"name": "n\\r\\n::x", "version": "1.0.0"}'
git add -A
git commit -qm head
annotation=$(GITHUB_ACTIONS=true bash "$script" HEAD~1 HEAD 2> /dev/null) \
  || true
cd -- "$work"
expected='::error file=packages/a/package.json::@scope/a changes its version'
expected+=' from "1.0.0" to "1%25\n::x"'
duplicate='::error file=packages/z%2Cy%3Ax/package.json::@scope/a is also in'
newline='::error file=packages/n/package.json::n%0D%0A::x is new at'

if [[ $annotation == *"$expected"* && $annotation == *"$duplicate"* &&
  $annotation == *"$newline"* ]]; then
  echo "ok - an escaped annotation on the runner"
else
  echo "not ok - an escaped annotation on the runner:"
  printf '%s\n' "$annotation" | sed 's/^/    /'
  failures=$((failures + 1))
fi

# Errors `read_globs` and `read_packages` report from inside a `$(…)`.
for case in null-manifest bad-glob; do
  base_repo "annotation-${case}"

  if [[ $case == null-manifest ]]; then
    put packages/a/package.json null
    needle='::error file=packages/a/package.json::Its package.json at HEAD'
  else
    put pnpm-workspace.yaml $'packages:\n  - "!packages/b"'
    needle='::error file=pnpm-workspace.yaml::It has a glob at HEAD'
  fi

  git add -A
  git commit -qm head
  annotation=$(GITHUB_ACTIONS=true bash "$script" HEAD~1 HEAD 2> /dev/null) \
    || true
  cd -- "$work"

  if [[ $annotation == *"$needle"* ]]; then
    echo "ok - an annotation from a captured function: ${case}"
  else
    echo "not ok - an annotation from a captured function: ${case}"
    printf '%s\n' "$annotation" | sed 's/^/    /'
    failures=$((failures + 1))
  fi
done

usage_status=0
bash "$script" HEAD > /dev/null 2>&1 || usage_status=$?

if [[ $usage_status == 2 ]]; then
  echo "ok - a wrong argument count"
else
  echo "not ok - a wrong argument count: exit ${usage_status}, expected 2"
  failures=$((failures + 1))
fi

if ((failures > 0)); then
  echo "${failures} case(s) failed."
  exit 1
fi
