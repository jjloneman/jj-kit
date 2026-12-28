trap cleanup EXIT
trap 'exit 1' HUP TERM
trap 'kill "${child_pid}" 2> /dev/null || return 0' INT
