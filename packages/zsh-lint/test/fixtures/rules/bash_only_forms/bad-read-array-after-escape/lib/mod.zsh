# The value is a whole word, though its escape is masked.
IFS=: read -r -d $'\0' -a words
