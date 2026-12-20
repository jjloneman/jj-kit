---
"@jjloneman/jj-kit-readme-badges": minor
---

The `📚 OKF` badge checks its bundle against `okf.config.json`'s `bundles` when the repo has that file, comments and trailing commas included, else against `package.json`'s `okf.bundles` as before. A broken `okf.config.json` fails the command for a README that shows the badge. The package now depends on `jsonc-parser`.
