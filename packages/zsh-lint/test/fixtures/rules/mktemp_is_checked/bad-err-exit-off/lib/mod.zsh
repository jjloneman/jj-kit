unsetopt pipe_fail err_exit
set +e
set -- -e
folder="$(mktemp -d "${TMPDIR:-/tmp}/x.XXXXXX")"
use_folder "${folder}"
