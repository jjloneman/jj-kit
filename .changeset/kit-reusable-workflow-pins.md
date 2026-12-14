---
"require-changeset": minor
"@jjloneman/jj-kit-eslint-plugin": minor
"@jjloneman/jj-kit-eslint-config": patch
---

Support pins of the kit's own reusable workflows: `jj-kit/pinned-uses` passes `jjloneman/jj-kit/.github/workflows/<name>.yml@<sha> # <name>@<x.y.z>`, and `require-changeset` ships a file outside every package's folder with the package whose manifest lists it in `"jj-kit": { "ships": [...] }`.
