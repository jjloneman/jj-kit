# Does it.
f() { { print -r -- a; }
  print -r -- "${0:A:h}"
  return 0
}
