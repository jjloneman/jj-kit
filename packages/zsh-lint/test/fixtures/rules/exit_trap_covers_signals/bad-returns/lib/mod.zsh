trap cleanup EXIT
trap 'return 1' HUP INT TERM
