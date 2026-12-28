if ! /usr/bin/git ls-files > "${list_file}"; then
  return 1
fi
