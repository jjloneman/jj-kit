# None of these runs mktemp.
if ! command -v mktemp > /dev/null; then
  whence mktemp; print -r -- missing
fi

rm -- mktemp > /dev/null
