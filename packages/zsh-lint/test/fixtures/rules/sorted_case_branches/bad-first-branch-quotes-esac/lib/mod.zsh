# The word that ends a `case` is inside quotes, where a command could start.
case "${1}" in a) print -r -- "; esac" ;;
  c) print -r -- c ;;
  b) print -r -- b ;;
esac
