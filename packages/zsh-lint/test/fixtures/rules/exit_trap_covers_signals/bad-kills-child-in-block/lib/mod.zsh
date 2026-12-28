trap cleanup EXIT
trap 'exit 1' HUP TERM
trap '{ kill "${child_pid}" } always { rm -f -- "${lock_file}.$$" }' INT
