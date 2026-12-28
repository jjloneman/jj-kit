# Cleans up. A plain function's return doesn't stop the script.
cleanup() {
  if ! rm -f -- "${lock_file}"; then
    return 1
  fi
}

trap cleanup EXIT HUP INT TERM
