# None of these words is `-a` or `-p`.
read -r "words?a -p b"
read -r -u "${fd}" -d $'\0' words
