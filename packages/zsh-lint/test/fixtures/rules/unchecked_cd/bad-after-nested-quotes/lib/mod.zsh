listed="$(list_lines "${1}")"
found="$(ls "${1}/")"
cd /tmp

case ${1} in
  a)
    print -r -- a
    ;;
  b)
    print -r -- b
    ;;
esac
