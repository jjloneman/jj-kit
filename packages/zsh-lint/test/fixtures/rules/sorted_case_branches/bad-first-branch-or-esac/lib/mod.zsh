# The first branch also matches the word that ends a `case`.
case "${1}" in a|esac) print -r -- a ;;
  c) print -r -- c ;;
  b) print -r -- b ;;
esac
