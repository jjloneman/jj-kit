---
"@jjloneman/jj-kit-eslint-config": minor
"@jjloneman/jj-kit-eslint-plugin": minor
---

Add `jj-kit/test-phase-comments`, which reports a test with no `// Given - …`, `// When - …` or `// Then - …` comment, and a phase with no hyphen and description; `eslint --fix` adds a blank line between two stacked ones. The config's `vitest` option turns it on. The config also keeps every stacked phase apart, where `eslint --fix` folded three comment lines into one block when the last two were each an `And`, a `Setup`, a `Cleanup`, a joined phase or one with no description. So a run of `//` lines in any TypeScript file is no longer made a block where lines that open with a label, such as `Setup:`, split it. The plugin exports the pattern as `PHASE_PATTERN`, for `long-comment-block`'s `partitionPattern`.
