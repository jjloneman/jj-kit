while IFS= read -r line; do
  print -r -- "${line}"
done < /tmp/file
# A comment isn't text, so it needs the blank line too.
print -r -- after
