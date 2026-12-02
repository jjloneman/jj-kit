---
"@jjloneman/jj-kit-eslint-config": minor
"@jjloneman/jj-kit-eslint-plugin": minor
---

Add `jj-kit/multi-key-item-spacing`, which wants a blank line around a YAML list item that's a mapping with more than one key and adds it with `--fix`, and `jj-kit/emoji-job-step-names`, which wants every GitHub Actions job's and named step's `name` to open with an emoji; both read YAML, so `recommended` leaves them out, and `jj-kit-eslint-config` turns the first on for every YAML file and the second on for GitHub's YAML.
