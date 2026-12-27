# A line in the first branch only starts with the word that ends a `case`.
case "${1}" in
  b)
    esac_count=1
    ;;
  a) print -r -- a ;;
esac
