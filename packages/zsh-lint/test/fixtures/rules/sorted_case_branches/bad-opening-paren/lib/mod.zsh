# Without its `(`, the first pattern belongs after the second.
case "${1}" in
  (bean) print -r -- bean ;;
  apple) print -r -- apple ;;
esac
