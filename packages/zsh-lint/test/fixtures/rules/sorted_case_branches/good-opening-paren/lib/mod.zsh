# A pattern may open with a `(`, which isn't part of it.
case "${1}" in
  (apple) print -r -- apple ;;
  bean) print -r -- bean ;;
  (*) print -r -- "$(date)" ;;
esac
case "${1}" in
  (apple)
    print -r -- apple
    ;;
  (*)
    print -r -- other
    ;;
esac
