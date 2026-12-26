# The first branch only starts with the word that ends a `case`.
case "${1}" in esac_a) print -r -- a ;;
  c) print -r -- c ;;
  b) print -r -- b ;;
esac
