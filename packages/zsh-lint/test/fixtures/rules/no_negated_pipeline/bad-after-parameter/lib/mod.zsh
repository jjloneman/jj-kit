if ! list_names $1| grep word > /dev/null; then
  return 1
fi
