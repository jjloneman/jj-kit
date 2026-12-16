---
"@jjloneman/jj-kit-readme-badges": patch
---

Write a folder's name as git holds it in every badge URL, so a name macOS keeps in decomposed Unicode, such as `café`, no longer gives a 404. A `jj-kit.badges.okf` path written with a backslash now fails the command with a message asking for `/`.
