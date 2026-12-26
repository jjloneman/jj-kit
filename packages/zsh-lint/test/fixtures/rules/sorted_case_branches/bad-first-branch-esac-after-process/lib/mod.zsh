# The word that ends a `case` is an argument, after a process substitution.
case "${1}" in a) cat <(date) esac ;;
  c) print -r -- c ;;
  b) print -r -- b ;;
esac
