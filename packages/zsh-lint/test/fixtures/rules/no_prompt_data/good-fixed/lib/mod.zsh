print -P "costs \$5" $'\n' # ${name}
print -P
print -u "${output}" -P '%F{red}stop%f' > "${log_file}"
print -r -- -P "${name}"
print -r -- '${name}' -P | read_names "${name}"
