if [[ ${1} == *[[:space:]]* && -n ${2} ]]; then
  print -r -- a
fi
