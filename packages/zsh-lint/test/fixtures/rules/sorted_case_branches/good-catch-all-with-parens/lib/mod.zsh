# The catch-all is last, and each body holds a `)` of its own.
case "${1}" in
  apple) print -r -- "$(date)" ;;
  *) print -r -- "unknown (${1}): $(date)" ;;
esac
