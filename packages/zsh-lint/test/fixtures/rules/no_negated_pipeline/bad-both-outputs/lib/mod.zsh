while ! list_names 2>&1 |& grep word > /dev/null; do
  sleep 1
done
