if [[ -n a ]]; then
  folder="$(mktemp -d "${TMPDIR:-/tmp}/x.XXXXXX")"
fi
