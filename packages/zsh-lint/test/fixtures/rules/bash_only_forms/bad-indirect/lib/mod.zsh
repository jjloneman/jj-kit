# Indirect expansion, which zsh writes as `${(P)name}`.
print -r -- "${!name}"
