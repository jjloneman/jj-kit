#!/usr/bin/env bash

# Fails when an OKF record no current sign-off covers isn't a draft, since
# `⏳ OKF drafts` counts drafts alone, so it would merge unseen; see
# docs/decisions/okf-bundles.md.
#
# - Usage: `okf status --format json | check-record-drafts.sh`, as
#   `pnpm okf:drafts` runs it.
#
# - A record fails when the owner never signed it off, or it was re-stamped
#   since, and its `status` isn't `draft`.
#   - A `deprecated` one passes, since a draft would lose its retirement; the
#     dashboard issue lists it once merged.
#   - One whose cited file alone changed, `renew`, passes, since its text is
#     still the one signed off.
#
# - Fails closed: empty input, or a report of another `schemaVersion`, is an
#   error, never a pass.
#
# - Needs `jq`, which GitHub's Ubuntu runners ship.
#   `check-record-drafts.test.sh`, beside it, runs it over fabricated reports.

set -euo pipefail

# The `okf status --format json` shape this reads, as of okf-tools 0.7.1.
readonly SCHEMA_VERSION=3

report=$(cat)

if ! jq -e --argjson version "$SCHEMA_VERSION" -s '
  length == 1 and (.[0] | type == "object"
    and .schemaVersion == $version and (.records | type == "array"))
' <<< "$report" > /dev/null 2>&1; then
  echo "check-record-drafts: stdin isn't an \`okf status --format json\`" \
    "report of schemaVersion ${SCHEMA_VERSION}." >&2
  exit 1
fi

paths=$(jq -r '
  .records[]
  | select((.state == "changed" or .state == "unverified")
    and .status != "draft" and .status != "deprecated")
  | .path
' <<< "$report")

if [[ -n $paths ]]; then
  {
    echo "check-record-drafts: these records need a sign-off but aren't drafts:"
    printf '%s\n' "$paths" | sed 's/^/  /'
    echo "Set each back with \`pnpm exec okf touch --draft --by <actor> <path>\`,"
    echo "or add \`status: draft\` by hand to one with no \`status\`."
  } >&2
  exit 1
fi

echo "Every record with no current sign-off is a draft."
