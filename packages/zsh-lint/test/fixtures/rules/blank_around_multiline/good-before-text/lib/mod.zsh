# A blank line below would change the heredoc's or the quote's text.
while IFS= read -r line; do
  print -r -- "${line}"
done <<EOF
first
EOF

for name in b a; do
  print -r -- "${name}"
done | awk '
  { print $1 }
'
