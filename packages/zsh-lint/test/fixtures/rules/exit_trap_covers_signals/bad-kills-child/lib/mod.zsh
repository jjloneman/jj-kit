trap cleanup EXIT
trap 'kill "${child_pid}"' HUP INT TERM
