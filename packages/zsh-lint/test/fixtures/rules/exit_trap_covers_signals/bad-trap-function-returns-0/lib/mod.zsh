trap cleanup EXIT
trap 'exit 1' HUP TERM

# Carries on.
TRAPINT() { return 0 }
