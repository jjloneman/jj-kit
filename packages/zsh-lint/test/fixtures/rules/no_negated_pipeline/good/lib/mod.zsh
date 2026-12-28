if ! names="$(list_names | sort)"; then
  return 1
fi

if list_names | grep word > /dev/null; then
  return 1
fi
