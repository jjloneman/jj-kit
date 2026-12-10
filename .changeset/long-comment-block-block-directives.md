---
"@jjloneman/jj-kit-eslint-plugin": patch
---

Read block comments' directives in `long-comment-block` as their tools do: a `@ts-expect-error` or `@ts-ignore` on a multi-line block's last line now leaves the run under it unfixed, even with code after it on its line, and the block unreported, while one that only opens a multi-line block no longer leaves the run under it unfixed, and a multi-line block that opens with oxlint's, Biome's, Deno's or TSLint's directive or `#region` is no longer reported as bare.
