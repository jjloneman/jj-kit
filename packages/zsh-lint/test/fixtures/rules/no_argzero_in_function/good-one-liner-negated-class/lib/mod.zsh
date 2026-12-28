# Closes on its own line.
first() { [[ ${1} == [^{]* || ${1} == [!{]* ]]; }

typeset -gr SCRIPT_PATH="${0:A}"

# A later function, which would end one read as open.
last() {
  print -r -- last
}
