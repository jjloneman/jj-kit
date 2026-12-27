# `${!}` is the last background job's process in zsh too.
sleep 1 &
wait "${!}"
