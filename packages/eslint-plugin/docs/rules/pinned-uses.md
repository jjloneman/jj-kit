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
  - a container image pinned by tag and digest,
    `docker://<image>:<tag>@sha256:<64 hex>`, written as Renovate's
    github-actions manager reads it, as for a third-party pin below, with
    nothing after it on its line but a ` #` comment, under `lockfile` too, since
    the lockfile pins actions, not images.
    - **It passes only when Renovate moves it on purpose**, so each of these is
      reported with its own message:
      - no tag, an empty one or `latest`, whose digest Renovate updates to
        `latest`'s, which can move a major version; another tag passes, such as
        `alpine:3.20` or `debian:bookworm-slim`;
      - a `$` anywhere, such as `docker://$REGISTRY/alpine:3@sha256:…`, which
        Renovate skips as a variable;
      - an image named `jjloneman/jj-kit` or a path under it, in any case, which
        the kit's Renovate preset turns the manager off for; one under a
        registry, such as `ghcr.io/jjloneman/jj-kit`, passes.
    - An empty name, such as `docker://:3@sha256:…`, isn't read as a digest pin,
      so it's reported as unpinned;
  - a full 40-character commit SHA with its exact tag on the same line, as
    `# vX.Y.Z`, which Renovate reads to update the pin, and no `.` or `..` as
    its owner, repo or a path segment.
    - **A third-party pin passes only as Renovate's github-actions manager reads
      it**, one line at a time, since a pin it can't read never moves:
      - on an indented `uses:` key's own line, with at most one `- ` before an
        unquoted key that has no anchor or tag;
      - the value bare or quoted, with no anchor, tag or escape on it;
      - a space right before the tag's `#`, since the manager finds the comment
        at ` #`;
      - so a quoted, tagged or anchored key, a value on the next line, a
        one-line flow mapping, an explicit `? uses` key, a key at the line's
        start and a tab right before the `#` are reported, with a message naming
        the plain form.
    - One of jj-kit's own actions, `jjloneman/jj-kit/actions/<name>@<sha>`, or
      reusable workflows, `jjloneman/jj-kit/.github/workflows/<name>.yml@<sha>`,
      names its own tag instead, as `# <name>@<x.y.z>`, the form the kit's
      Renovate preset reads; the name must be the path's, so
      `setup@<sha> # pack-release@1.0.0` is reported.
    - The kit's tag is an exact `x.y.z`, with one space after the `#` and
      nothing after it.
    - **A kit pin passes only as the preset reads it**, since the preset turns
      Renovate's built-in manager off for every path in jj-kit's repo, so a pin
      in any other form never moves:
      - on the `uses:` line, the value bare or quoted, with no anchor, tag or
        escape on it, and the key unquoted; a tag or an anchor on the key
        passes, since the preset reads past it;
      - the path in lowercase, as `jjloneman/jj-kit/actions/<name>` or
        `jjloneman/jj-kit/.github/workflows/<name>.yml`, with no `.` in the
        name, so `.yaml` or a nested path is reported;
      - so a kit pin with `# vX.Y.Z`, a kit exact tag under `lockfile`, and any
        other path in jj-kit's repo, in any case, are reported, each with a
        message naming the kit's form.
- **It reports an empty `uses:`**, a bare anchor or tag included, as it does
  `uses: ~`; a mapping or a sequence is some other key, such as an input named
  `uses`, so it's left alone, unless its key is an alias or sits in a mapping
  key, as below.
- **It reads through a YAML anchor or tag** to tell what a `uses:` names, and
  then reports one on a pin's value, such as `uses: &checkout …`, or on a
  third-party pin's or an image's key, where Renovate can't read past it, though
  a kit pin's key may carry one, as above; it reports an alias,
  `uses: *checkout`, since it doesn't follow one to its anchor; write the pinned
  value where it's used.
- **It reports a `uses` key written as an alias**, such as `*u : <pin>` after
  `x: &u uses`, **and a `uses:` inside a mapping key**, such as `? uses: <pin>`,
  whatever the value, since Renovate never reads one, and `check-action-pins.sh`
  misses a `uses:` in a key and reads an alias key only by its anchor's name;
  write a plain `uses:` key.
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
    - The tag is written as the manager reads it too, as above, with nothing
      after it on its line but a ` #` comment, so a tab before the `#`, or a
      flow mapping's `}` or `,`, is reported.
    - A reusable workflow call, `<owner>/<repo>/.github/workflows/<file>@<ref>`,
      still needs its SHA, since a lockfile doesn't pin the call itself; the
      lockfile of the repo that defines it pins its steps.
    - A SHA pin with its tag still passes.
    - An image pinned by digest is held to the manager's line as without the
      option, since the lockfile doesn't pin images.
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
