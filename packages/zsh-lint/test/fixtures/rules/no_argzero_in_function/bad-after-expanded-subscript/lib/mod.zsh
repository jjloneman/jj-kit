# Does it.
f() { print -r -- "${MAP["${1%"/"}"]//"}"/}"
  print -r -- "${0:A:h}"
  return 0
}
