trap cleanup EXIT

for signal_name in HUP INT TERM; do
  trap 'exit 1' "${signal_name}"
done
