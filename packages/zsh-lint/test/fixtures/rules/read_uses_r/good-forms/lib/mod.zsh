print -r -- read this
while IFS= read -r line; do
  print -r -- "${line}"
done
IFS=$'\n' read -r -u 3 line
read -d '' -r line; print -- x
