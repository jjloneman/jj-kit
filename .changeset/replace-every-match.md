---
"@jjloneman/jj-kit-eslint-config": minor
"@jjloneman/jj-kit-eslint-plugin": minor
---

Add `jj-kit/no-first-only-replace`, on in the plugin's `recommended` and so in the config for TypeScript, which reports a `.replace` that changes only the first match of a string nearly always meant everywhere, such as `text.replace("\n", "\r\n")`. It reads the patterns CodeQL's `js/incomplete-sanitization` does, plus `"\r\n"`, and suggests `replaceAll` rather than fixing, since that changes what the code does. Where only the first match is meant, turn it off on that line and say why.
