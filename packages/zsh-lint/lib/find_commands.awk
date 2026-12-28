# Prints `line:column` for each place a command's name is run.
#
# - It reads the command view. The regex for what can come before a name is in
#   the environment, as BEFORE_NAME, since `-v` rewrites backslashes.
#
# - Each name is tested with the text before it, rather than matched together
#   with it, as the longest match would skip a first name for a second one.
#
# - Awk has no local keyword, so extra parameters are a function's locals. The
#   extra spaces before them are awk's convention for showing where they start.

# Reports whether the name at a position is a command, by its bare name or path.
function is_command(line, position, width,    after, before) {
  after = substr(line, position + width, 1)
  if (after != "" && after !~ /[[:space:];&|()<>`]/) {
    return 0
  }

  before = substr(line, 1, position - 1)
  sub(/[A-Za-z0-9_.\/-]*\/$/, "", before)

  # The first item of an array, as in `words=(git ls-files)`, isn't run.
  if (before ~ /[A-Za-z0-9_\]]\+?=\([[:space:]]*$/) {
    return 0
  }

  return before ~ ENVIRON["BEFORE_NAME"]
}

{
  offset = 0
  while ((found = index(substr($0, offset + 1), name)) > 0) {
    offset += found
    if (is_command($0, offset, length(name))) {
      print NR ":" offset
    }
  }
}
