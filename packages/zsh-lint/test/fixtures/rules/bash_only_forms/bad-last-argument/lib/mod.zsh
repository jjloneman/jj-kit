# Bash gives the last argument here, and zsh the last job's process.
print -r -- "${!#}"
