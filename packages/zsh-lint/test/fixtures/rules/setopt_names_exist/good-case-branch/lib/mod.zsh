case ${1} in
  a) setopt no_unset ;;
  b) setopt pipe_fail ;|
  *) setopt no_unset |& cat ;;
esac
