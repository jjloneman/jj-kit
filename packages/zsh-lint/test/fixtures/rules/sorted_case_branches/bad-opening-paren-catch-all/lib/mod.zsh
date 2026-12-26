# The catch-all is first, behind a `(`.
case "${1}" in
  (*) print -r -- other ;;
  (apple) print -r -- apple ;;
esac
