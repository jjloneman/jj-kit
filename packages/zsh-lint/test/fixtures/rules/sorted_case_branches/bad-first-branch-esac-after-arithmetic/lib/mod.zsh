# The word that ends a `case` is an argument, right after arithmetic.
case "${1}" in a) print -r -- $((1 + 2)) esac ;;
  c) print -r -- c ;;
  b) print -r -- b ;;
esac
