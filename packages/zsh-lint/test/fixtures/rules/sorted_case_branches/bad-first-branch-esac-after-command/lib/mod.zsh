# The word that ends a `case` is an argument, right after nested commands.
case "${1}" in a) print -r -- $(print -r -- $(date)) esac ;;
  c) print -r -- c ;;
  b) print -r -- b ;;
esac
