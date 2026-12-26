SOURCED_FILES=(lib/*)
exempt lib/mod.zsh --rules no_echo,no_backticks --lines 1-2 --issue https://example.com/1
