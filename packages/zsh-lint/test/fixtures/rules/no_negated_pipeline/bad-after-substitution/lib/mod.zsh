if ! print -r -- "$(list_names "$(pwd)")" | grep word > /dev/null; then
  return 1
fi
