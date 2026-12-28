d="$(mktemp -d "${TMPDIR:-/tmp}/x.XXXXXX")"

if is_ready; then
  use_folder "${d}"
fi
