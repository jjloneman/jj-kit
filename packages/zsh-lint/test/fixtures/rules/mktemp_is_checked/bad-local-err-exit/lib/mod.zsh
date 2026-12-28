# Stops on an error, but in here alone.
run_step() {
  setopt local_options err_exit
  use_folder
}

folder="$(mktemp -d "${TMPDIR:-/tmp}/x.XXXXXX")"
use_folder "${folder}"
