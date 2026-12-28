setopt ERR_EXIT
folder="$(mktemp -d "${TMPDIR:-/tmp}/x.XXXXXX")"
use_folder "${folder}"
