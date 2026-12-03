---
"@jjloneman/jj-kit-eslint-plugin": patch
---

Read TypeScript's `//` directives in `long-comment-block` as TypeScript does: a `@ts-expect-error` or `@ts-ignore` whose name runs on, such as `@ts-ignore-next`, and `@ts-nocheck` or `@ts-check` in any case now end a run, so `--fix` no longer folds them into a block, while `//* @ts-ignore` no longer leaves the run under it unfixed.
