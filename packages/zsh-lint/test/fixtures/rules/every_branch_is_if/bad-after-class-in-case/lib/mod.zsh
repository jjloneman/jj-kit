case ${1} in
  [[:alpha:]_]*)
    print -r -- a
    ;;
esac

true && print -r -- b
