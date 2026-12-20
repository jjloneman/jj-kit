# @jjloneman/jj-kit-readme-badges

## 0.3.0

### Minor Changes

- ✨ **repo:** The `📚 OKF` badge checks its bundle against `okf.config.json`'s `bundles` when the repo has that file, comments and trailing commas included, else against `package.json`'s `okf.bundles` as before. A broken `okf.config.json` fails the command for a README that shows the badge. The package now depends on `jsonc-parser`. (fb4c934)

## 0.2.2

### Patch Changes

- 🔧 **readme-badges:** Percent-encode the branch name in every badge URL, and let `--branch` take any name git allows, such as `release/v1#2`, except one with no letter or digit, or with `]`, `<`, `{`, a backtick or `$$`, which could break the row. `"lastCommit": true` fails the command on a branch with a `#`, which shields.io's badge refuses. (a1231b7)
- 🔧 **readme-badges:** Refuse a `jj-kit.badges.custom` badge whose `image` URL holds `%00`, since GitHub's renderer, which npmjs.com uses too, drops such an image. The README now says npmjs.com shows a custom badge as GitHub does. (cab2547)
- 🔧 **readme-badges:** Write a folder's name as git holds it in every badge URL, so a name macOS keeps in decomposed Unicode, such as `café`, no longer gives a 404. A `jj-kit.badges.okf` path written with a backslash now fails the command with a message asking for `/`. (a1231b7)

## 0.2.1

### Patch Changes

- 🔧 **readme-badges:** Percent-encode a file's path in the URLs the `VS Code` and `OKF` badges have shields.io fetch, so one in a folder such as `my package` or `C#` no longer reads "invalid query parameter: url" or "resource not found". A row changes only when that path holds a character other than unaccented letters, digits, `-`, `_`, `.`, `~` and `/`; rerun the command if `--check` then reports it. `"lastCommit": true` now fails the command in a folder whose name shields.io's badge refuses, such as one with a space, rather than writing a broken badge. (1f808bc)

## 0.2.0

### Minor Changes

- ✨ **readme-badges:** Add eight settings under `jj-kit.badges`, which a package's row and a repo's row both take. `codeql`, `dependencies`, `lastCommit`, `prettier`, `release`, `stars` and `vscode` each show a badge when `true`: CodeQL's status, the runtime dependency count, the last commit to the README's folder, the root's Prettier version, the latest GitHub release, GitHub stars and the `engines.vscode` range. `custom` lists shields.io badges the kit doesn't make, each with its `alt`, `image`, `label` and `link`. All are off unless set, so no row changes, and one whose source is missing fails the command, naming it. (1a42fe7)
- ✨ **readme-badges:** Add three settings under `jj-kit.badges` for a published package's row: `"scorecard": true` and `"typescript": true` show the `OpenSSF Scorecard` and `TypeScript` badges a repo's row has, and `okfLabel` replaces the `📚 OKF` badge's label, such as with `📚 decisions`. Each is off unless set, so no row changes, and one whose file is missing fails the command, naming it. The sort now skips every leading emoji, flags and skin tones included. (29ae6d5)

## 0.1.0

### Minor Changes

- ✨ **readme-badges:** The `jj-kit-readme-badges` command writes a README's shields.io badge row from its `package.json` between two marker comments, a published package's row sorted by label or a repo's in a fixed order, and with `--check` exits 1 when a row no longer matches. (6fc1323)
