trap cleanup EXIT

# Carries on, as it returns 0.
TRAPINT() {
  print -r -- stopping

  return 0
}

trap 'exit 129' HUP
trap 'exit 143' TERM
