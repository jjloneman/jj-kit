#!/usr/bin/env bash

# Runs `check-record-drafts.sh` over fabricated `okf status` reports, and
# fails when any case's exit status or message isn't what it expects.
#
# - Run by `pnpm check` and CI's `🧪 Tests`; needs `jq`.

set -euo pipefail

script="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" > /dev/null && pwd)"
script+=/check-record-drafts.sh
failures=0

# Prints a report of one record, `docs/a.md`.
#
# - $1: its `state`.
# - $2: its `status`, as JSON, such as `"draft"` or `null`.
report() {
  printf '{"records": [{"path": "docs/a.md", "state": "%s", "status": %s}]' \
    "$1" "$2"
  printf ', "schemaVersion": 3}\n'
}

# Checks the script's verdict on a report.
#
# - $1: the case's name.
# - $2: the expected exit status.
# - $3: a fixed string the output must hold.
# - $4: the report.
expect() {
  local name=$1 status=$2 needle=$3 output actual=0

  output=$(bash "$script" <<< "$4" 2>&1) || actual=$?

  if [[ $actual != "$status" || $output != *"$needle"* ]]; then
    echo "not ok - ${name}: exit ${actual}, expected ${status}, \"${needle}\""
    printf '%s\n' "$output" | sed 's/^/    /'
    failures=$((failures + 1))
  else
    echo "ok - ${name}"
  fi
}

readonly PASS="Every record with no current sign-off is a draft."
readonly BAD_REPORT="report of schemaVersion 3"

expect "a signed-off record" 0 "$PASS" "$(report verified '"stable"')"
expect "a draft never signed off" 0 "$PASS" "$(report unverified '"draft"')"
expect "a draft changed since" 0 "$PASS" "$(report changed '"draft"')"
expect "a deprecated record" 0 "$PASS" "$(report changed '"deprecated"')"
expect "a cited file changed" 0 "$PASS" "$(report renew '"stable"')"
expect "no records" 0 "$PASS" '{"records": [], "schemaVersion": 3}'
expect "an edit left stable" 1 "  docs/a.md" "$(report changed '"stable"')"
expect "a new stable record" 1 "  docs/a.md" "$(report unverified '"stable"')"
expect "no status, read as stable" 1 "  docs/a.md" "$(report changed null)"
expect "the hint for no status" 1 "add \`status: draft\`" "$(report changed null)"
expect "empty input" 1 "$BAD_REPORT" ""
expect "not JSON" 1 "$BAD_REPORT" "[okf] failed"
expect "another schema" 1 "$BAD_REPORT" '{"records": [], "schemaVersion": 4}'
expect "no records list" 1 "$BAD_REPORT" '{"schemaVersion": 3}'

if ((failures > 0)); then
  echo "${failures} case(s) failed." >&2
  exit 1
fi
