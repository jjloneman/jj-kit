# Each block ends its branch.
case "${1}" in
  a)
    if [[ -n ${2} ]]; then
      print -r -- a
    fi
    ;&
  b)
    if [[ -n ${2} ]]; then
      print -r -- b
    fi
    ;|
  *) ;;
esac
