# Each of these only looks the name up.
tool_path="$(command -v mktemp)"
tool_path="$(whence -p mktemp)"
command -pv mktemp
command -p -v mktemp
command -v -- mktemp
hash mktemp
type mktemp
where mktemp
which mktemp
sudo -n command -v mktemp > /tmp/file
print -r -- "$(command -v awk) $(command -v mktemp)"
