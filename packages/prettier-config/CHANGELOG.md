# @jjloneman/jj-kit-prettier-config

## 0.2.0

### Minor Changes

- ✨ **prettier-config:** Wrap Markdown at 80 columns in the base config, all but changesets and each `CHANGELOG.md`: a repo that didn't wrap its Markdown runs `pnpm format` when it takes this version, or its format check fails, and one with its own wrap for all Markdown deletes it, since it would still wrap changelogs; to turn it off, or leave a folder out, add an override with `proseWrap: "preserve"` after `...OVERRIDES`. (dc49fba)

## 0.1.2

### Patch Changes

- ✨ **readme-badges:** The README's badge row is now written by `jj-kit-readme-badges`, between two marker comments, from a `jj-kit.badges` key in `package.json`; on `jj-kit-git-hooks` the pnpm badge shows only `MAJOR.MINOR.PATCH`, as the root README's does. (6fc1323)

## 0.1.1

### Patch Changes

- 📝 **repo:** The README opens with a row of shields.io badges, sorted by label: CI, coverage, downloads, GitHub, last updated, license, node, npm, OKF, each required peer, provenance and unpacked size, plus types where the package ships them and pnpm on `jj-kit-git-hooks`. (14a6310)

## 0.1.0

### Minor Changes

- ✨ **prettier-config:** Publish the shared Prettier config, which formats git hooks as shell and keeps JSONC free of trailing commas, with `createZshConfig` for repos with zsh scripts. (9f466a4)

### Patch Changes

- 🔧 **prettier-config:** Keep `prettier-plugin-sh` to shell scripts, so Prettier skips the ignore files, `.env` files, Dockerfiles, csh and tmux configs, `.cgi` scripts, and other non-shell files the plugin claimed, and Markdown fences tagged with them; a tool that names files to Prettier, such as lint-staged, needs `--ignore-unknown`, and an override with `parser: "dockerfile"` keeps formatting Dockerfiles. (6c69c0e)
