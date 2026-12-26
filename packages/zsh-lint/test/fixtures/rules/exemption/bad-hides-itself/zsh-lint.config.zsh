# An exemption for the config itself can't hide a bad one.
SOURCED_FILES=(lib/*)
exempt zsh-lint.config.zsh --rules exemption
exempt lib/gone.zsh --rules no_echo --issue https://example.com/1
