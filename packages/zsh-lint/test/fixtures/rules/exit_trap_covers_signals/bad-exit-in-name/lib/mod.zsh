trap cleanup EXIT
trap 'exit_code=1' HUP INT TERM
