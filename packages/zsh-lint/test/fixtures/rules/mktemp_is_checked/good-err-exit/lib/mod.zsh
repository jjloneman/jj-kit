setopt no_unset err_exit
folder="$(mktemp -d "${TMPDIR:-/tmp}/x.XXXXXX")"
use_folder "${folder}"
