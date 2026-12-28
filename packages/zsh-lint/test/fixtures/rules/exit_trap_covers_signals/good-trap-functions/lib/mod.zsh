trap cleanup EXIT

# Stops, as zsh does for a status that isn't 0.
TRAPHUP() {
  return 129
}

# Stops.
TRAPINT() {
  return $((128 + ${1}))
}

# Stops.
TRAPTERM() {
  exit 143
}
