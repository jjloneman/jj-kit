print -rl -- ("a/"|"b/")"${1}"
cd /tmp

case ${1} in
  a)
    print -r -- a
    ;;
esac
