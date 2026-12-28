while IFS= read -r name; do
  use_name "${name}"
done < <(git ls-files)
