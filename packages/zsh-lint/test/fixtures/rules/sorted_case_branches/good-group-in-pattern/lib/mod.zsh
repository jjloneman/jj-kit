# A `(` that groups part of a pattern belongs to it, and sorts before letters.
case "${1}" in
  (b|c)d) print -r -- "$(date)" ;;
  a) print -r -- a ;;
  d(e|f)) print -r -- "$(date)" ;;
  *) print -r -- "$(date)" ;;
esac
