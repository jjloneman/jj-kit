trap cleanup EXIT
trap 'cleanup; trap - HUP; kill -HUP $$' HUP
trap 'cleanup; trap - INT; kill -s INT -- "$$"' INT
trap 'cleanup; trap - TERM; kill -TERM ${sysparams[pid]}' TERM
