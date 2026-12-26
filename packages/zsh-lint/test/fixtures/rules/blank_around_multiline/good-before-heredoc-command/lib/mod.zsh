# A command in the heredoc doesn't make its line code.
while IFS= read -r line; do
  print -r -- "${line}"
done <<EOF
first $(date)
EOF
