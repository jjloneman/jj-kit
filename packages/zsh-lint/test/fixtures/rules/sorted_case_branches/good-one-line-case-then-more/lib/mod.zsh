# Each one-line case has more after it on its line.
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in x) print -r -- x ;; esac ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in x) print -r -- x ;; esac; print -r -- y ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in x) print -r -- x ;; esac& ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in x) print -r -- x ;; esac| cat ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in x) print -r -- x ;; esac> /dev/null ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in x) print -r -- x ;; esac < /dev/null ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        x=$(
          case "${3}" in x) print -r -- x ;; esac)
        ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        {
          case "${3}" in x) print -r -- x ;; esac}
        ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        `
          case "${3}" in x) print -r -- x ;; esac`
        ;;
    esac
    ;;
  b) print -r -- b ;;
esac
