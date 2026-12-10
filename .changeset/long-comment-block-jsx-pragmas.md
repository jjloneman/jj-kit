---
"@jjloneman/jj-kit-eslint-plugin": patch
---

`long-comment-block` ends a `//` run at a JSX pragma, such as `@jsxImportSource`, which TypeScript, Deno and swc read only in a block, so its fix no longer turns one on, and leaves a multi-line block that holds one out of the bare report.
