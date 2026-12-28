# no_grep_q_in_pipeline reports this too, for another reason.
if ! list_names | grep -q word; then
  return 1
fi
