# Stops.
stop_early() {
  exit 1
}

# Stops through another function.
TRAPINT() {
  stop_early
}

trap cleanup EXIT
trap stop_early HUP TERM
