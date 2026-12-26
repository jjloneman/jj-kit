# The loop is code, in a command that a quote holds.
result="$(for name in b a; do
  print -r -- "${name}"
done < /tmp/file
print -r -- after)"
