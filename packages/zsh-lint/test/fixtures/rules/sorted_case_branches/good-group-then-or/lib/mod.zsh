# A `|` after the first group goes on with the pattern.
case "${1}" in
  (b) | a) print -r -- a ;;
  (b) | c) print -r -- c ;;
  (b)*) print -r -- b ;;
esac
