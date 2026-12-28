trap cleanup EXIT
trap 'exit 1' HUP TERM
trap 'kill "${child_pid}" && rm -f -- "${lock_file}.$$"' INT
