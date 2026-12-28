if ! list_names "${1}" ${2} $3 ${${4}:h} | grep word > /dev/null; then
  return 1
fi
