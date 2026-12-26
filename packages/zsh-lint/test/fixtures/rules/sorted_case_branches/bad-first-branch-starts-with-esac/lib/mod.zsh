# A command in the first branch only starts with the word that ends a `case`.
case "${1}" in a) esac_count=1 ;;
  c) print -r -- c ;;
  b) print -r -- b ;;
esac
