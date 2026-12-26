# The one-line case sits in a branch, and the next branch is out of order.
case "${1}" in
  b)
    case "${2}" in x) print -r -- x ;; esac
    ;;
  a) print -r -- a ;;
esac
