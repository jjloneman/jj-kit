# The one-line case leaves nothing behind for the outer branches to meet.
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in x) print -r -- x ;; esac
        ;;
    esac
    ;;
  b) print -r -- b ;;
esac
