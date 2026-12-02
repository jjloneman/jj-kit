# jj-kit/pinned-uses

- One of [`jj-kit-eslint-plugin`](../../README.md#-rules)'s rules.
- It reads YAML, so `recommended` leaves it out: turn it on beside
  eslint-plugin-yml, as the README's [Setup](../../README.md#-setup) shows.

- **Reports a `uses:` that an upstream could move**, in a workflow or an
  action's `action.yml`.
- **It passes three forms:**
  - a local path inside the repo, such as `./actions/setup` or
    `./.github/workflows/ci.yml`, with no `.` or `..` segment that could climb
    out of it;
  - a container image pinned by digest, `docker://<image>@sha256:<64 hex>`;
  - a full 40-character commit SHA with its exact tag on the same line, as
    `# vX.Y.Z`, which Renovate reads to update the pin, and no `.` or `..` as
    its owner, repo or a path segment.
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
