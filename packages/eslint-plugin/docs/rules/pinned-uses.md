# jj-kit/pinned-uses

- One of [`jj-kit-eslint-plugin`](../../README.md#-rules)'s rules.
- It reads YAML, so `recommended` leaves it out: turn it on beside
  eslint-plugin-yml, as the README's [Setup](../../README.md#-setup) shows.

- **Reports a `uses:` that an upstream could move**, in a workflow or an
  action's `action.yml`.
- **It passes three forms:**
  - a local path inside the repo, with no `.` or `..` segment that could climb
    out of it:
    - `./<path>`, read from the checkout, such as `./actions/setup` or
      `./.github/workflows/ci.yml`;
    - `$/<path>`, which the runner reads from the running commit with no
      checkout, such as `$/actions/setup`;
  - a container image pinned by digest, `docker://<image>@sha256:<64 hex>`;
  - a full 40-character commit SHA with its exact tag on the same line, as
    `# vX.Y.Z`, which Renovate reads to update the pin, and no `.` or `..` as
    its owner, repo or a path segment.
    - One of jj-kit's own actions, `jjloneman/jj-kit/actions/<name>@<sha>`, may
      name the action's own tag instead, as `# <name>@<x.y.z>`, the form the
      kit's Renovate preset reads; the name must be the path's, so
      `setup@<sha> # pack-release@1.0.0` is reported.
    - The kit's tag is an exact `x.y.z`, with one space after the `#` and
      nothing after it; a kit path it reports gets a message naming this form.
    - A kit pin with `# vX.Y.Z` still passes, as does a kit exact tag under
      `lockfile`, though the kit has no `v` tags and its Renovate preset never
      updates either.
- **It reports an empty `uses:`**, a bare anchor or tag included, as it does
  `uses: ~`; a mapping or a sequence is some other key, such as an input named
  `uses`, so it's left alone.
- **It reads through a YAML anchor or tag**, such as `uses: &checkout …`, and
  reports an alias, `uses: *checkout`, since it can't follow one to its anchor;
  write the pinned value where it's used.
- **Not fixable**: the SHA has to be looked up from the tag, with
  `gh api repos/<owner>/<repo>/commits/<tag> -q .sha`.
- It reads YAML through eslint-plugin-yml's `yml/yaml` language, so ESLint stops
  with a config error if it's turned on for another language.
- **Options:**
  - `lockfile`, `false` by default: turn it on for the workflows a workflow
    lockfile, `.github/workflows/actions.lock`, pins, and an exact tag passes
    there too, since the lockfile pins it to its commit and GitHub's runner
    enforces it.
    - An exact tag is `@vX.Y.Z`, or one with one prefix, such as
      `@verify/v0.5.1`; not `@v1`, `@main` or a prerelease.
    - A reusable workflow, `<owner>/<repo>/.github/workflows/<file>@<ref>`,
      still needs its SHA, since a lockfile doesn't pin it.
    - A SHA pin with its tag still passes.
    - The option is set by glob, not read from disk, so turn it on only where
      the lockfile is committed, and keep `gh actions-lock --verify` in CI.

```ts
export default defineConfig({
  files: [".github/workflows/*.{yml,yaml}"],
  rules: {
    "jj-kit/pinned-uses": ["error", { lockfile: true }],
  },
});
```

- ❌ Fails:

```yaml
steps:
  - uses: actions/checkout@v7
```

- ✅ Passes:

```yaml
steps:
  - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
```
