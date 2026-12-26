# Each way a one-line case can end leaves nothing behind for the outer one.
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in a) esac
        ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in a) { print -r -- x } esac
        ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in a) [[ -n x ]] esac
        ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in esac
        ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in a) print -r -- x & esac
        ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in a) print -r -- x ;| esac
        ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in a) print -r -- x ;;  esac
        ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in a) print -r -- x; esac
        ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in a) { print -r -- x;} esac
        ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in a) print -r -- x &! esac
        ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in a) print -r -- x &| esac
        ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in a) print -r -- $(print -r -- $(date)); esac
        ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in a) x=$(date) esac
        ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in a) x="$(date)" esac
        ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in a) { print -r -- x &} esac
        ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in a) { { print -r -- x;}} esac
        ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in a) print -r -- "esac" ;; esac
        ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in a) print -r -- esac ;; esac
        ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in \*) print -r -- x ;; esac
        ;;
    esac
    ;;
  b) print -r -- b ;;
esac
case "${1}" in
  a)
    case "${2}" in
      c)
        case "${3}" in a) [[ ${4} == \( ]] ;; esac
        ;;
    esac
    ;;
  b) print -r -- b ;;
esac
