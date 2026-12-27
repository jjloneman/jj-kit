# The inner block is the last thing in its loop.
names="$(for name in a b; do
  if [[ ${name} == a ]]; then
    print -r -- "${name}"
  fi
done)"
