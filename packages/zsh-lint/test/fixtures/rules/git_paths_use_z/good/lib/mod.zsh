git ls-files -z
git ls-files -coz --exclude-standard
git diff --name-only -z
git grep -lz word
git grep -l --null word
git -C "${repo}" ls-files \
  -z
git ls-files -mz
list_command=(git ls-files)
