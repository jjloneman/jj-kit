if ! folder="$(mktemp -d "${TMPDIR:-/tmp}/x.XXXXXX")"; then
  return 1
fi
