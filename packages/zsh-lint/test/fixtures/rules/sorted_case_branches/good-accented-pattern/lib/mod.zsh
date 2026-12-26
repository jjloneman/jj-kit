# A letter of more than one byte comes before the pattern's `)`.
case "${1}" in
  "é") print -r -- "$(date)" ;;
  "é"!) print -r -- "$(date)" ;;
  *) print -r -- "$(date)" ;;
esac
