# Blanks what a lint rule must not read, keeping every line and column.
#
# - view=code keeps only code, so quoted text can't look like a command.
#
# - view=expand also keeps double-quoted text and unquoted heredocs, where a
#   variable can still expand.
#
# - view=comment keeps only comments, so a rule can tell one from a heredoc.
#
# - view=text prints 1 for each line that starts inside a quote or a heredoc,
#   where an added blank line would change the text, and 0 for the others.
#
# - Grep-style checks can't fully parse zsh, so this tracks quotes, heredocs,
#   arithmetic, command substitutions and comments, and nothing else.
#
# - Awk has no local keyword, so extra parameters are a function's locals. The
#   extra spaces before them are awk's convention for showing where they start.

# Returns spaces as wide as the text.
function blank_text(text,    spaces, position) {
  spaces = ""
  for (position = 1; position <= length(text); position++) {
    spaces = spaces " "
  }

  return spaces
}

# Copies a piece of the line to the output, and moves past it.
function copy_text(text) {
  out = out text
  cursor += length(text)
  return
}

# Reports whether the text ends inside quotes that opened in an expansion.
#
# - Each `${` starts quotes of its own, and only a `}` outside them closes it,
#   so `"${map["${key}"]//"` does, and `"${name}"` and `${name%"/"` don't.
function ends_in_nested_quote(text,    character, level, position, quoted) {
  level = 0
  for (position = 1; position <= length(text); position++) {
    character = substr(text, position, 1)
    if (character == "\\") {
      position++
    } else if (character == "\"") {
      quoted[level] = !quoted[level]
    } else if (substr(text, position, 2) == "${") {
      level++
      quoted[level] = 0
      position++
    } else if (character == "}" && level > 0 && !quoted[level]) {
      level--
    }
  }

  return level > 0 && quoted[level]
}

# Reports whether a `#` right after a `(` starts a flag, not a comment.
#
# - After a pattern or a `{`, as in `*(#qN)`, `[0-9](#c${n})` or `${(#X)name}`,
#   the parenthesis can't open a subshell or a list, so it's always a flag.
#
# - Elsewhere it's one only when it's written as one, up to its `)`. That holds
#   after a `)` too: `(a|b)(#c2)` is a flag, and `name()(# note` a subshell.
#
# - The letters are the ones zshexpn's "Globbing Flags" lists, and `q` starts a
#   list of qualifiers. A count can be `2`, `${n}`, `$n` or `$((n + 1))`.
function is_glob_flag(text, before,    count) {
  if (before != "" && before !~ /[[:space:]=;&|()<>]/) {
    return 1
  }

  count = "([0-9,]+|[$][{][^}]*[}]|[$][A-Za-z0-9_]+|[$][(][(].*[)][)])+"

  return text ~ /^#q[^[:space:]]*\)/ ||
    text ~ ("^#([bBeiIlmMsuU]|[ac]" count ")+\\)")
}

# Reports whether the brace at the cursor is only text, not code.
#
# - That's one alone in quotes nested in an expansion's, as in
#   `"${name//"{"/}"`, read the way is_quoted_paren says.
#
# - The quote just before it must open inside the expansion, as the `}` in
#   `${name%"/"}"/b"` or `{"a/","b/"}"*"` really closes something.
function is_quoted_brace(character) {
  return character ~ /[{}]/ && cursor > 2 &&
    substr($0, cursor - 2, 4) ~ /^[\/%#*]"[{}]"$/ &&
    substr($0, cursor + 2, 1) ~ /[\/*}]/ &&
    ends_in_nested_quote(substr($0, 1, cursor - 1))
}

# Reports whether the parenthesis at the cursor is only text, not code.
#
# - That's one alone in quotes that are nested in others, as in
#   `"${name//"("/}"`, which these views read as closed before it and opened
#   after it. Only an expansion has an operator before and more pattern after.
#
# - A `)` in a command substitution closes it, as in `"$(ls "${1}/")"`.
function is_quoted_paren(character) {
  if (character == ")" && stack[depth] == "subst") {
    return 0
  }

  return character ~ /[()]/ && cursor > 2 &&
    substr($0, cursor - 2, 4) ~ /^[\/%#*]"[()]"$/ &&
    substr($0, cursor + 2, 1) ~ /[\/*}]/
}

# Reports whether the single quote at the cursor is only text, not code.
#
# - That's one alone in quotes nested in an expansion's, as in
#   `"${name//"'"/}"`, read the way is_quoted_paren says. The expansion must be
#   open on this line, since `"a/"'"/ b'` really opens a single-quoted string.
function is_quoted_quote(character) {
  return character == "'" && cursor > 2 &&
    substr($0, cursor - 2, 4) ~ /^[\/%#*]"'"$/ &&
    substr($0, cursor + 2, 1) ~ /[\/*}]/ &&
    substr($0, 1, cursor - 1) ~ /[$][{][^}]*$/
}

# Leaves the innermost quote or command substitution.
function pop_state() {
  if (depth > 0) {
    depth--
  }

  return
}

# Prints a heredoc line in the views that keep it, without its escaped
# characters, which expand nothing, and spots its end.
function print_heredoc_line(    candidate) {
  candidate = $0
  if (active_dash) {
    sub(/^\t+/, "", candidate)
  }

  if (candidate == active_end) {
    active_end = ""
    print_view("")
    return
  }

  if (view == "expand" && !active_quoted) {
    candidate = $0
    gsub(/\\[\\$`]/, "  ", candidate)
    print candidate
    return
  }

  print_view("")
  return
}

# Prints a line of the view, or in the text view, whether it starts in text.
function print_view(text) {
  if (view == "text") {
    print (is_text ? 1 : 0)
    return
  }

  print text
  return
}

# Enters a quote or command substitution.
function push_state(state) {
  depth++
  stack[depth] = state
  parens[depth] = 0
  return
}

# Records a heredoc opening here, to start on the next line.
#
# - A quoted or backslashed delimiter turns off expansion in the body.
function read_heredoc_opening(rest,    opening) {
  opening = substr(rest, 1, RLENGTH)
  pending_dash = opening ~ /^<<-/
  sub(/^<<-?[ \t]*/, "", opening)
  pending_quoted = opening ~ /^['"\\]/
  gsub(/['"\\]/, "", opening)
  pending_end = opening
  return
}

# Handles one character of code.
#
# - Right after `(`, a `#` can start a glob flag, such as `*(#qN)`, rather than
#   a comment.
function scan_code(character,    is_flag, is_word_start, next_one, rest) {
  rest = substr($0, cursor)
  next_one = substr($0, cursor + 1, 1)
  is_flag = previous == "(" &&
    is_glob_flag(rest, cursor > 2 ? substr($0, cursor - 2, 1) : "")
  is_word_start = cursor == 1 || previous ~ /[[:space:];&|(]/
  if (character == "#" && is_word_start && !is_flag && arithmetic == 0) {
    comment = rest
    out = out blank_text(rest)
    cursor = line_length + 1
  } else if (rest ~ /^<<</) {
    copy_text("<<<")
  } else if (rest ~ /^\$\(\(/) {
    arithmetic++
    copy_text("$((")
  } else if (rest ~ /^\(\(/) {
    arithmetic++
    copy_text("((")
  } else if (arithmetic > 0 && rest ~ /^\)\)/) {
    arithmetic--
    copy_text("))")
  } else if (character == "\\" && next_one != "" &&
      rest !~ /^\\[A-Za-z_]/) {
    out = out "  "
    cursor += 2
  } else if (character == "$" && next_one == "'") {
    push_state("ansi")
    copy_text("$'")
  } else if (character == "$" && next_one == "(") {
    push_state("subst")
    copy_text("$(")
  } else if (is_quoted_brace(character) || is_quoted_quote(character)) {
    out = out (view == "expand" ? character : " ")
    cursor++
  } else if (character == "'") {
    push_state("single")
    copy_text(character)
  } else if (character == "\"") {
    push_state("double")
    copy_text(character)
  } else {
    scan_plain_code(character, rest)
  }

  return
}

# Handles a double-quoted character.
#
# - Inside "$((...))", the markers stay so later tools see it close, and the
#   text is treated as quoted, so it can't open a heredoc.
function scan_double(character) {
  if (character == "\\") {
    out = out "  "
    cursor += 2
  } else if (character == "\"") {
    pop_state()
    copy_text(character)
  } else if (substr($0, cursor, 3) == "$((") {
    quoted_arithmetic++
    copy_text("$((")
  } else if (quoted_arithmetic > 0 && substr($0, cursor, 2) == "))") {
    quoted_arithmetic--
    copy_text("))")
  } else if (substr($0, cursor, 2) == "$(") {
    push_state("subst")
    copy_text("$(")
  } else {
    out = out (view == "expand" ? character : " ")
    cursor++
  }

  return
}

# Handles code that opens nothing, apart from a heredoc for the next line.
function scan_plain_code(character, rest,    delimiter) {
  if (is_quoted_paren(character)) {
    out = out (view == "expand" ? character : " ")
    cursor++
    return
  }

  delimiter = "('[^']+'|\"[^\"]+\"|\\\\?[^[:space:];&|<>()'\"]+)"
  if (arithmetic == 0 && character == "<" &&
      match(rest, "^<<-?[ \t]*" delimiter)) {
    read_heredoc_opening(rest)
  }

  if (stack[depth] == "subst" && character == "(") {
    parens[depth]++
  }

  if (stack[depth] == "subst" && character == ")") {
    if (parens[depth] == 0) {
      pop_state()
    } else {
      parens[depth]--
    }
  }

  copy_text(character)
  return
}

# Handles a character inside single quotes or $'...'.
function scan_single(character) {
  if (character == "\\" && stack[depth] == "ansi") {
    out = out "  "
    cursor += 2
  } else if (character == "'") {
    pop_state()
    copy_text(character)
  } else {
    out = out " "
    cursor++
  }

  return
}

BEGIN {
  active_end = ""
  arithmetic = 0
  depth = 0
  is_text = 0
  parens[0] = 0
  pending_end = ""
  quoted_arithmetic = 0
  stack[0] = "code"
}

{
  is_text = active_end != "" || stack[depth] ~ /^(ansi|double|single)$/
  if (active_end != "") {
    print_heredoc_line()
    next
  }

  line_length = length($0)
  cursor = 1
  out = ""
  comment = ""
  previous = ""
  while (cursor <= line_length) {
    character = substr($0, cursor, 1)
    if (stack[depth] == "double") {
      scan_double(character)
    } else if (stack[depth] == "single" || stack[depth] == "ansi") {
      scan_single(character)
    } else {
      scan_code(character)
    }

    previous = character
  }

  # A subshell inside a subshell also opens with "((", and never closes as "))",
  # so arithmetic only carries over a line when it's explicitly continued.
  if ($0 !~ /\\$/) {
    arithmetic = 0
    quoted_arithmetic = 0
  }

  print_view(view == "comment" ? comment : out)
  if (pending_end != "") {
    active_end = pending_end
    active_quoted = pending_quoted
    active_dash = pending_dash
    pending_end = ""
  }
}
