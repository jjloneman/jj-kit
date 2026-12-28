# Makes the folder, whose status is mktemp's.
make_folder() {
  folder="$(mktemp -d "${TMPDIR:-/tmp}/x.XXXXXX")"
}
