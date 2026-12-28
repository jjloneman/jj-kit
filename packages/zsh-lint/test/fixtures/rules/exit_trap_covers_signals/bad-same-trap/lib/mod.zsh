# A trap that doesn't exit lets the script carry on.
trap 'rm -f -- "${lock_file}"' EXIT HUP INT TERM
