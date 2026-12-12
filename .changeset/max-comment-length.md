---
"@jjloneman/jj-kit-eslint-plugin": minor
"@jjloneman/jj-kit-eslint-config": minor
---

Add `max-comment-length`, in `recommended`, which reports a comment that runs past column 80, since Prettier never wraps one; a line no wrap could bring within 80, such as one holding a long URL or code span, and a directive are left alone.
