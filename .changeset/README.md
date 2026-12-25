# Changesets

- **Every PR adds or edits a changeset here**, and CI fails a PR that doesn't.
  - The version PR, and a Renovate PR that ships nothing, are exempt; see
    [AGENTS.md](../AGENTS.md#-ci).
- **A PR that should cut a release runs `pnpm changeset`**, which asks for:
  - the packages it bumps;
  - each bump (`patch`, `minor`, or `major`);
  - the line it adds to each package's `CHANGELOG.md`.
- **A summary opens with no gitmoji or bold label**, such as `✨ **scope:**` or
  `**Breaking:**`: the changelog adds them from the PR's title, and CI fails a
  summary that writes its own.
- **A PR that releases nothing runs `pnpm changeset --empty`.**
- See [AGENTS.md](../AGENTS.md#-versioning--releases) for the full release flow.
