#!/usr/bin/env bash

# Fails when AGENTS.md reaches its byte budget, so a PR that grows it past the
# rule at the top of AGENTS.md fails instead of passing unnoticed.
#
# - Reads the root AGENTS.md, found from this script's own folder so it works
#   from any working directory, or the path given as its one argument, such
#   as a test copy, which its messages then name.
#
# - Runs after formatting, in `pnpm check` and in CI's `🧹 Lint & format`
#   after `pnpm format:check`, since Prettier's rewrap changes the size.
#
# - A missing or unreadable file fails: the size is a bare assignment, never
#   `local` or a `$(…)` inside `(( ))`, which would swallow `wc`'s failure.

set -euo pipefail

# 24 KiB, the budget AGENTS.md's own rule sets, which leaves 8 KiB of Codex's
# 32 KiB default `project_doc_max_bytes` for nested AGENTS.md files.
readonly BUDGET_BYTES=24576

if (($# > 0)); then
  file=$1
  label=$1
else
  # `cd` prints the folder when `CDPATH` matches, so silence it.
  script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" > /dev/null && pwd)
  file="${script_dir}/../../AGENTS.md"
  label=AGENTS.md
fi

if [[ ! -f $file ]]; then
  echo "check-agents-size: no file at ${file}" >&2
  exit 1
fi

size=$(wc -c < "$file")

# macOS pads `wc`'s number with spaces; arithmetic drops them.
size=$((size))

if ((size >= BUDGET_BYTES)); then
  message="${label} is ${size} bytes, at or over its ${BUDGET_BYTES}-byte"
  message+=" budget: keep each rule to one line, and move procedures and"
  message+=" reasoning to docs/references/maintaining.md or a record."

  # The runner reads workflow commands from stdout, as GitHub documents them.
  if [[ ${GITHUB_ACTIONS:-} == true ]]; then
    echo "::error file=${label}::${message}"
  else
    echo "check-agents-size: ${message}" >&2
  fi

  exit 1
fi

echo "${label} is ${size} bytes, $((BUDGET_BYTES - size)) under its budget."
