# Each closing word is followed by more of its own statement or branch.
for name in b a; do
  print -r -- "${name}"
done | while IFS= read -r line; do
  print -r -- "${line}"
done

for name in b a; do
  print -r -- "${name}"
done \
  > /tmp/file

for name in b a; do
  print -r -- "${name}"
done |
  sort

for name in b a; do
  print -r -- "${name}"
done &&
  print -r -- done

for name in b a; do
  print -r -- "${name}"
done || {
  print -r -- failed
}

{
  print -r -- a
} always {
  print -r -- b
}

case "${1}" in
  a)
    if [[ -n ${2} ]]; then
      print -r -- a
    fi ;;
  b)
    if [[ -n ${2} ]]; then
      print -r -- b
    fi ;&
  *) ;;
esac
