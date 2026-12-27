# The `|` is a pattern's or a redirect's, so nothing runs mktemp.
case "${1}" in
  awk|mktemp) print -r -- "${1}" ;;
esac

print -r -- text >|mktemp
