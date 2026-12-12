---
"@jjloneman/jj-kit-eslint-plugin": patch
"@jjloneman/jj-kit-eslint-config": patch
---

`emoji-job-step-names` now checks a job's or step's `name` written as an alias key, such as `*n : build`, and reads `jobs`, `steps` and `runs` keys written that way, as well as a number used as a job id.
