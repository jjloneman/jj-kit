# The first function's `}` is indented, and the path is read between the others.
first() {
  print -r -- one
  }

# Ends before the path is read.
second() {
  print -r -- two
}

typeset -gr SCRIPT_PATH="${0:A}"

# A last function.
third() {
  print -r -- three
}
