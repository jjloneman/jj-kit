if [[ -n "$(git ls-files -- "${name}")" ]]; then
  use_name "${name}"
fi

if ! git ls-files --error-unmatch "${name}" > /dev/null; then
  return 1
fi
