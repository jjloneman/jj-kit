# An escaped dollar in a heredoc is text.
cat <<TEXT
\$HOME and \$1
TEXT
