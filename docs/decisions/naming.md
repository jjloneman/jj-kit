---
type: Decision
title: "How the repo and its packages are named"
description:
  "The repo is `jj-kit`, and each package is `@jjloneman/jj-kit-<name>` under
  the owner's existing npm scope, so the packages sort together and Renovate can
  group them by prefix."
tags:
  - naming
  - npm
  - npm-scope
  - packages
  - renovate
status: stable
generated: { by: "claude-code/claude-opus-5-6", at: "2027-01-01T18:28:29Z" }
verified:
  - { by: "human:jjloneman", at: "2026-12-15T20:01:01Z" }
  - { by: "human:jjloneman", at: "2026-12-25T10:57:33Z" }
  - { by: "human:jjloneman", at: "2026-12-27T08:42:16Z" }
  - { by: "human:jjloneman", at: "2026-12-27T15:26:24Z" }
  - { by: "human:jjloneman", at: "2026-12-27T16:26:39Z" }
  - { by: "human:jjloneman", at: "2026-12-31T13:36:10Z" }
  - { by: "human:jjloneman", at: "2027-01-02T04:01:38Z" }
---

# How the repo and its packages are named

- The kit needs a repo name, and its packages need npm names that read as one
  family.

## Decision

- **As of 2026-11-25,** except the packages' prefix, which is as of 2026-11-28.
- **The repo is `jj-kit`**, and the root `package.json`, which is private, is
  named `jj-kit` too.
- **Each package is `@jjloneman/jj-kit-<name>`**, under the owner's existing
  `@jjloneman` npm scope, as of 2026-11-28 ([#45]):
  - `jj-kit-changesets-changelog`;
  - `jj-kit-eslint-config`;
  - `jj-kit-eslint-plugin`;
  - `jj-kit-git-hooks`;
  - `jj-kit-prettier-config`;
  - `jj-kit-tsconfig`;
  - `jj-kit-agents-size`, as of 2026-12-13 ([#170]);
  - `jj-kit-readme-badges`, as of 2026-12-13 ([#160]);
  - `jj-kit-doctor`, as of 2026-12-15 ([#233]);
  - `jj-kit-vitest-config`, as of 2026-12-25 ([#280]);
  - `jj-kit-zsh-lint`, as of 2026-12-25 ([#293]);
  - `jj-kit-agents-conventions`, as of 2026-12-31 ([#281]).
- **One package breaks the pattern: `@jjloneman/create-jj-kit`**, as of
  2027-01-01 ([#282]), in `packages/create/`, whose command is `create-jj-kit`.
  - `pnpm create @jjloneman/jj-kit` runs the package of that name and no other:
    pnpm puts `create-` in front of the name it's given, and has no option to
    run a different one. A run of pnpm 12.30.1 against a stand-in registry,
    which printed each package it asked for, showed both.
  - **Rejected: `@jjloneman/jj-kit-create`,** which would keep every package
    under one prefix. `pnpm create` can't reach it, so starting a repo would
    take `pnpm dlx @jjloneman/jj-kit-create`, which is harder to remember.
- **`jj-kit-git-hooks`' commands take the prefix too:** `jj-kit-commit-msg`,
  `jj-kit-pre-commit` and `jj-kit-pre-push`; so do `jj-kit-agents-conventions`',
  `jj-kit-agents-size`'s, `jj-kit-readme-badges`', `jj-kit-doctor`'s and
  `jj-kit-zsh-lint`'s commands, each named as its package is.
- **Rejected: `@jjloneman/kit-<name>`,** the prefix until [#45], since "kit"
  alone could mean anything, while `jj-kit-` names the repo a package comes
  from.
  - As of 2026-11-28, only `@jjloneman/kit-changesets-changelog` was ever
    published under it, at 0.1.0; it carries on as
    `@jjloneman/jj-kit-changesets-changelog` from 0.1.1.
  - The owner deprecates the old name on npm by hand once 0.1.1 publishes; as of
    2026-11-28 neither has happened.
  - Tags and changelog lines made under the old prefix stay as history.
- **Each action is named for what it does**, with no prefix, since its path
  already names the repo: `jjloneman/jj-kit/actions/<name>`.
- **A package's folder drops the prefix:** `packages/<name>/`, which is also the
  commit scope (`feat(eslint-config): ✨ …`).

## Why

- The prefix matches the repo's name and the ESLint plugin's `jj-kit/`
  namespace, so a package's name says where it comes from.
- The shared `jj-kit-` prefix sorts the packages together in a `package.json`
  and on npm.
- Renovate can group every kit package update by the `@jjloneman/jj-kit-`
  prefix.
- The existing scope needs no new npm organization, and is already excluded from
  the owner's dependency moratorium as `@jjloneman/*`.

## Consequences

- The owner's other `@jjloneman` packages, such as okf-tools, share the scope
  but not the prefix, so a prefix rule picks out only the kit.
- A rule for the `@jjloneman/jj-kit-` prefix misses `create-jj-kit`, which no
  repo installs, so none needs it updated.
- The kit's actions aren't npm packages, so their Renovate updates carry the
  package name `jjloneman/jj-kit` instead, and a rule for every kit update names
  both ([#24]).

## Links

- [#1], the roadmap.
- [#3], which records this decision.
- [#45], which renamed the packages from `@jjloneman/kit-<name>`.
- [#160], which adds `jj-kit-readme-badges`.
- [#233], which adds `jj-kit-doctor`.
- [#280], which adds `jj-kit-vitest-config`.
- [#281], which adds `jj-kit-agents-conventions`.
- [#282], which adds `create-jj-kit`.

[#1]: https://github.com/jjloneman/jj-kit/issues/1
[#3]: https://github.com/jjloneman/jj-kit/issues/3
[#24]: https://github.com/jjloneman/jj-kit/issues/24
[#45]: https://github.com/jjloneman/jj-kit/issues/45
[#160]: https://github.com/jjloneman/jj-kit/issues/160
[#170]: https://github.com/jjloneman/jj-kit/issues/170
[#233]: https://github.com/jjloneman/jj-kit/issues/233
[#280]: https://github.com/jjloneman/jj-kit/issues/280
[#281]: https://github.com/jjloneman/jj-kit/issues/281
[#282]: https://github.com/jjloneman/jj-kit/issues/282
[#293]: https://github.com/jjloneman/jj-kit/issues/293
