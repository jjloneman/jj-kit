# Two bars start another command, not a pipeline.
if [[ -n ${1} ]] || grep -q a /tmp/file; then
  print -r -- a
fi
