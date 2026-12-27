# An operator on `${!}` works in zsh too.
print -r -- "${!:-0}" "${!-none}"
