trap '
  rm -f -- "${lock_file}"
' EXIT
