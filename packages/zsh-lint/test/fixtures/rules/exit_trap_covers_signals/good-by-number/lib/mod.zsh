trap cleanup 0
trap 'exit 129' 1
trap 'exit 130' SIGINT
trap 'exit 143' 15
