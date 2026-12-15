---
"@jjloneman/jj-kit-doctor": minor
---

Add the `jj-kit-doctor` command, which a repo runs on itself to list every kit package, action and reusable workflow as in use, outdated, missing or not applicable, with the next step for each and a link to its setup. It changes no file, prints JSON with `--json`, and marks the public-only pieces as not applicable with `--private`.
