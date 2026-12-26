# The first branch passes the word that ends a `case` as an argument.
case "${1}" in a) print -r -- esac ;;
  c) print -r -- c ;;
  b) print -r -- b ;;
esac
