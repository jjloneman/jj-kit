print -r -- "$(print -r -- "${name//"("/}" "${name//")"/}")"
cd /tmp

case ${1} in
  a)
    print -r -- a
    ;;
esac
