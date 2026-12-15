---
"@jjloneman/jj-kit-readme-badges": minor
---

Add eight settings under `jj-kit.badges`, which a package's row and a repo's row both take. `codeql`, `dependencies`, `lastCommit`, `prettier`, `release`, `stars` and `vscode` each show a badge when `true`: CodeQL's status, the runtime dependency count, the last commit to the README's folder, the root's Prettier version, the latest GitHub release, GitHub stars and the `engines.vscode` range. `custom` lists shields.io badges the kit doesn't make, each with its `alt`, `image`, `label` and `link`. All are off unless set, so no row changes, and one whose source is missing fails the command, naming it.
