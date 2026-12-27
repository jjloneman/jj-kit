---
"@jjloneman/jj-kit-doctor": minor
---

Report whether the repo's `check` script runs each kit tool the repo uses, and fail `--check` when it isn't seen to: `check/lint` (`eslint`), `check/typecheck` (`tsc`), `check/coverage` (`vitest --coverage`), `check/format` (`prettier`), `check/agents-size` and `check/badges`. It follows commands joined by `&&` and `pnpm <script>` calls, names what it can't follow, and never runs the script. A repo that runs a gate where the command can't see, such as inside a script file, lists it in `jj-kit.skip` by that name with a reason. `--json` gains `gates`.
