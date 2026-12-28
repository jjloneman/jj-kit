if ! list_names || list_names; then
  return 1
fi

if ! list_names >| "${1}"; then
  return 1
fi

if ! [[ ${1} == (a|b) ]]; then
  return 1
fi

if ! ((${1} | 2)); then
  return 1
fi

if ! list_names; then list_names | sort; fi

if ! list_names ${first:|second}; then
  return 1
fi

if ((! ${1} | 2)); then
  return 1
fi
