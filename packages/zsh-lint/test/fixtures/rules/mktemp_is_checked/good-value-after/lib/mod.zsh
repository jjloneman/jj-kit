folder="$(mktemp -d "${TMPDIR:-/tmp}/x.XXXXXX")"

# A failure leaves it empty.
if [[ -z "${folder}" ]]; then
  return 1
fi
