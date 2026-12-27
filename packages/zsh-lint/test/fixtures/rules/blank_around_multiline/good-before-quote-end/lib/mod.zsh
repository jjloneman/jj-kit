# The quote closes on the next line, or holds a command, and is text still.
for name in b a; do
  print -r -- "${name}"
done | awk '
  { print $1 }'

while IFS= read -r line; do
  print -r -- "${line}"
done <<< "
first $(date)"
