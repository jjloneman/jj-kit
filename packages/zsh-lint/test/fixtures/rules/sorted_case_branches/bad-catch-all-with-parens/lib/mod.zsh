# The catch-all is first, and its body holds a `)` of its own.
case "${1}" in
  *) print -r -- "$(date)" ;;
  apple) print -r -- apple ;;
esac
