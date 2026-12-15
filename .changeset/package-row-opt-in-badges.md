---
"@jjloneman/jj-kit-readme-badges": minor
---

Add three settings under `jj-kit.badges` for a published package's row: `"scorecard": true` and `"typescript": true` show the `OpenSSF Scorecard` and `TypeScript` badges a repo's row has, and `okfLabel` replaces the `📚 OKF` badge's label, such as with `📚 decisions`. Each is off unless set, so no row changes, and one whose file is missing fails the command, naming it. The sort now skips every leading emoji, flags and skin tones included.
