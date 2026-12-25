# How the linter checks its own zsh.
ENTRY_FILES=(bin/* test/run.zsh test/*.test.zsh)
IGNORED_FILES=(test/fixtures/*)
SCRIPT_FILES=()
SOURCED_FILES=(lib/*.zsh test/*helpers.zsh)
