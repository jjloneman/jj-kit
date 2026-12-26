# The command each runner starts takes mktemp as an argument.
env A=1 grep mktemp < /tmp/file
print -r -- /tmp | xargs grep -l mktemp 2> /dev/null
sudo command -v mktemp > /dev/null
sudo -n rm mktemp > /tmp/file
sudo -u root rm mktemp > /tmp/file
timeout 5 grep mktemp < /tmp/file
