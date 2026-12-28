if ! list_names ${${${1}:h}:t} | grep word > /dev/null; then
  return 1
fi
