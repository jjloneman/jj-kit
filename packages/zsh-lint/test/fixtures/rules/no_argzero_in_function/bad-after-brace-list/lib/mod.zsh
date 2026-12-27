# Does it.
f() { print -r -- {a,b}
  print -r -- "${0:A:h}"
  return 0
}
