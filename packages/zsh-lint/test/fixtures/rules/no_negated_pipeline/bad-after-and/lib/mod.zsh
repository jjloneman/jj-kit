if [[ -n a ]] && ! list_names | grep word > /dev/null; then
  return 1
fi
