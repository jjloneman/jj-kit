# @jjloneman/jj-kit-changesets-changelog

<!-- jj-kit-badges:start -->

[![CI status on main](https://img.shields.io/github/actions/workflow/status/jjloneman/jj-kit/ci.yml?branch=main&label=CI&logo=githubactions&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml?query=branch%3Amain)
[![Test coverage, enforced at 100%](https://img.shields.io/badge/coverage-100%25-brightgreen?logo=vitest&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml?query=branch%3Amain)
[![npm downloads per month](https://img.shields.io/npm/dm/@jjloneman/jj-kit-changesets-changelog?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-changesets-changelog)
[![Source on GitHub](https://img.shields.io/badge/GitHub-jjloneman%2Fjj--kit-181717?logo=github&logoColor=white)](https://github.com/jjloneman/jj-kit/tree/main/packages/changesets-changelog)
[![Last published](https://img.shields.io/npm/last-update/@jjloneman/jj-kit-changesets-changelog?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-changesets-changelog)
[![License](https://img.shields.io/npm/l/@jjloneman/jj-kit-changesets-changelog?logo=opensourceinitiative&logoColor=white)](https://github.com/jjloneman/jj-kit/blob/main/LICENSE)
[![Node.js engine range](https://img.shields.io/node/v/@jjloneman/jj-kit-changesets-changelog?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![npm version](https://img.shields.io/npm/v/@jjloneman/jj-kit-changesets-changelog?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-changesets-changelog)
[![Design decisions in OKF](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2Fjjloneman%2Fjj-kit%2Fmain%2Fdocs%2Fdecisions%2Findex.md&search=okf_version%3A%20%22%28.%2A%29%22&replace=v%241&label=%F0%9F%93%9A%20OKF)](https://github.com/jjloneman/jj-kit/blob/main/docs/decisions/changelog-format.md)
[![Changesets peer range](https://img.shields.io/npm/dependency-version/@jjloneman/jj-kit-changesets-changelog/peer/@changesets/cli?label=peer%20Changesets)](https://github.com/changesets/changesets)
[![Provenance signed](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40jjloneman%2Fjj-kit-changesets-changelog%2Flatest&search=%22predicateType%22%3A%22https%3A%2F%2Fslsa%5C.dev%2Fprovenance%2Fv%5B0-9%5D%2B%22&replace=signed&label=provenance&color=brightgreen&logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-changesets-changelog)
[![Types bundled](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40jjloneman%2Fjj-kit-changesets-changelog%2Flatest&search=%22types%22%3A%22%5B%5E%22%5D%2B%5C.d%5C.%5Bcm%5D%3Fts%22&replace=bundled&label=types&logo=typescript&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-changesets-changelog)
[![Unpacked size](https://img.shields.io/npm/unpacked-size/@jjloneman/jj-kit-changesets-changelog?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-changesets-changelog)

<!-- jj-kit-badges:end -->

- A [Changesets](https://github.com/changesets/changesets) changelog formatter
  that prefixes each line with the gitmoji and scope of the commit that added
  the changeset.
- After a squash merge, that commit's subject is the PR title, so a repo whose
  PR titles follow `<type>(<scope>): <gitmoji> <subject>` gets a changelog that
  reads like its history.
- Part of [jj-kit](https://github.com/jjloneman/jj-kit), my shared repo kit.
- Named `@jjloneman/kit-changesets-changelog` through 0.1.0.

## 📖 Table of contents

- [📦 Install](#-install)
- [📝 Lines](#-lines)
- [🧩 API](#-api)

## 📦 Install

- Node 26 or later.

```sh
pnpm add --save-dev --save-exact @jjloneman/jj-kit-changesets-changelog
```

- Then name it in `.changeset/config.json`:

```json
{ "changelog": "@jjloneman/jj-kit-changesets-changelog" }
```

## 📝 Lines

- **Each changeset's line** is
  `- <gitmoji> **<scope>:** <summary> (<short hash>)`.
  - A `!` after the type adds `**Breaking:**` after the scope.
  - A subject that isn't a conventional commit just drops the prefix.
  - A commit git has no record of, such as a hash from before a squash, gives
    the bare summary with no hash.
  - A commit git fails to read for another reason keeps its hash, without a
    gitmoji or scope, and prints a warning.
  - A scope's Markdown characters are escaped, so `fix(*)` stays bold.
  - A summary's later lines are indented under the bullet.
- **A summary never writes its own gitmoji, scope or `**Breaking:**`**, since
  the line would show it twice; write `Add the react preset.`, not
  `✨ **eslint-config:** Add the react preset.`
  - The kit's
    [require-changeset](https://github.com/jjloneman/jj-kit#require-changeset)
    action fails a PR whose changeset opens with one, in a repo whose
    `changelog` names this package.
- **Dependency bumps** get one `Updated dependencies` line naming the
  changesets' commits, then one sub-item per bumped package.
- **git runs from the current directory**, since Changesets passes the formatter
  none; run `changeset version` from the repo root, as it expects.
- **A sample `CHANGELOG.md`**, from a PR titled
  `feat(eslint-config): ✨ add the react preset (#12)`:

  ```md
  ## 1.1.0

  ### Minor Changes

  - ✨ **eslint-config:** Add the react preset. (b4fc42d)

  ### Patch Changes

  - Updated dependencies [0a1b2c3]
    - @jjloneman/jj-kit-eslint-plugin@1.2.0
  ```

## 🧩 API

- The default export is Changesets'
  `{ getReleaseLine, getDependencyReleaseLine }`.
- `formatReleaseLine`, `parseConventionalSubject` and `readCommitSubject` are
  also exported, with their types, for reuse.
