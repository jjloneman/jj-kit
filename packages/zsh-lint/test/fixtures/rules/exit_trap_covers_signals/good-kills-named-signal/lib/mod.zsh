# Cleans up, then stops as the signal would have.
on_signal() {
  trap - "${1}"
  kill -"${1}" $$
}

trap cleanup EXIT
trap 'on_signal HUP' HUP
trap 'on_signal INT' INT
trap 'trap - TERM; kill -s "${signal_name}" $$' TERM
