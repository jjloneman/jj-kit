# Cleans up and stops.
stop_early() {
  cleanup
  exit 1
}

trap cleanup EXIT
trap stop_early HUP INT TERM
