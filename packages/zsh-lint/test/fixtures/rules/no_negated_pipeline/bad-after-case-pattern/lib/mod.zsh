case "${1}" in
  word) ! list_names | grep word > /dev/null ;;
esac
