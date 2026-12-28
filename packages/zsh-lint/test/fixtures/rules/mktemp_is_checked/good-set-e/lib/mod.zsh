set -euo pipefail
folder="$(mktemp -d "${TMPDIR:-/tmp}/x.XXXXXX")"
use_folder "${folder}"
