# @jjloneman/jj-kit-vitest-config

<!-- jj-kit-badges:start -->

[![CI status on main](https://img.shields.io/github/actions/workflow/status/jjloneman/jj-kit/ci.yml?branch=main&label=CI&logo=githubactions&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml?query=branch%3Amain)
[![Test coverage, enforced at 100%](https://img.shields.io/badge/coverage-100%25-brightgreen?logo=vitest&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml?query=branch%3Amain)
[![npm downloads per month](https://img.shields.io/npm/dm/@jjloneman/jj-kit-vitest-config?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-vitest-config)
[![Source on GitHub](https://img.shields.io/badge/GitHub-jjloneman%2Fjj--kit-181717?logo=github&logoColor=white)](https://github.com/jjloneman/jj-kit/tree/main/packages/vitest-config)
[![Last published](https://img.shields.io/npm/last-update/@jjloneman/jj-kit-vitest-config?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-vitest-config)
[![License](https://img.shields.io/npm/l/@jjloneman/jj-kit-vitest-config?logo=opensourceinitiative&logoColor=white)](https://github.com/jjloneman/jj-kit/blob/main/LICENSE)
[![Node.js engine range](https://img.shields.io/node/v/@jjloneman/jj-kit-vitest-config?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![npm version](https://img.shields.io/npm/v/@jjloneman/jj-kit-vitest-config?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-vitest-config)
[![Design decisions in OKF](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2Fjjloneman%2Fjj-kit%2Fmain%2Fdocs%2Fdecisions%2Findex.md&search=okf_version%3A%20%22%28.%2A%29%22&replace=v%241&label=%F0%9F%93%9A%20OKF)](https://github.com/jjloneman/jj-kit/blob/main/docs/decisions/vitest-config.md)
[![@vitest/coverage-v8 peer range](https://img.shields.io/npm/dependency-version/@jjloneman/jj-kit-vitest-config/peer/@vitest/coverage-v8?label=peer%20%40vitest%2Fcoverage-v8)](https://www.npmjs.com/package/@vitest/coverage-v8)
[![Vitest peer range](https://img.shields.io/npm/dependency-version/@jjloneman/jj-kit-vitest-config/peer/vitest?label=peer%20Vitest&logo=vitest&logoColor=white)](https://vitest.dev/)
[![Provenance signed](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40jjloneman%2Fjj-kit-vitest-config%2Flatest&search=%22predicateType%22%3A%22https%3A%2F%2Fslsa%5C.dev%2Fprovenance%2Fv%5B0-9%5D%2B%22&replace=signed&label=provenance&color=brightgreen&logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-vitest-config)
[![Types bundled](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40jjloneman%2Fjj-kit-vitest-config%2Flatest&search=%22types%22%3A%22%5B%5E%22%5D%2B%5C.d%5C.%5Bcm%5D%3Fts%22&replace=bundled&label=types&logo=typescript&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-vitest-config)
[![Unpacked size](https://img.shields.io/npm/unpacked-size/@jjloneman/jj-kit-vitest-config?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-vitest-config)

<!-- jj-kit-badges:end -->

- A shared Vitest config that fails below 100% coverage, and also fails when
  coverage measured nothing, which Vitest's own threshold passes.
- Part of [jj-kit](https://github.com/jjloneman/jj-kit), my shared repo kit.

## 📖 Table of contents

- [📦 Install](#-install)
- [🔧 Use](#-use)
- [🎛️ Options](#️-options)
- [🚦 What fails](#-what-fails)
- [🚪 Covering a script](#-covering-a-script)
- [🗂️ Workspaces](#️-workspaces)
- [➕ Other settings](#-other-settings)

## 📦 Install

- Vitest and its V8 coverage provider, 5.0.4 or later, and Node 26.

```sh
pnpm add --save-dev --save-exact @jjloneman/jj-kit-vitest-config vitest @vitest/coverage-v8
```

## 🔧 Use

- Call `createConfig` in `vitest.config.ts`:

```ts
import type { ViteUserConfig } from "vitest/config";

import { createConfig } from "@jjloneman/jj-kit-vitest-config";

const CONFIG: ViteUserConfig = createConfig({
  exclude: { "src/main.ts": "only calls main(), which the tests import" },
  root: import.meta.dirname,
  sources: ["src/**/*.ts"],
  tests: ["src/**/*.test.ts"],
});

export default CONFIG;
```

- Then add the script that runs the gate, and run it in CI and the repo's
  combined check:

```json
{ "scripts": { "test:coverage": "vitest run --coverage" } }
```

- **Plain `vitest run` measures nothing**, so it never fails on coverage: a run
  of one test file would otherwise fail for every file it doesn't touch.

## 🎛️ Options

| Option     | Required                | What it is                                                                 |
| ---------- | ----------------------- | -------------------------------------------------------------------------- |
| `root`     | yes                     | The repo's folder, `import.meta.dirname`, which every glob is relative to  |
| `sources`  | yes                     | Globs of the files to measure; one no test touches counts as 0%            |
| `tests`    | unless it's a workspace | Globs of the test files; no other file runs as a test                      |
| `projects` | in place of `tests`     | Vitest's own [projects](https://vitest.dev/guide/projects), passed as is   |
| `exclude`  | no                      | Each file or glob left out of coverage, mapped to the reason it's left out |

- **`sources` has no default**, so code outside `src/`, such as `scripts/`,
  isn't left out without a word.
- **The config also sets** the `v8` provider, 100% thresholds for statements,
  branches, functions and lines, and the `html`, `json`, `json-summary` and
  `text` reporters, with the text table also in `coverage/coverage.txt`.

## 🚦 What fails

- **Loading the config**, with every problem named at once, when:
  - `sources` is empty, or one of its globs matches no file to measure, once
    test files, `root`'s own Vitest or Vite config file and `exclude` are taken
    out;
  - a `sources` glob is blank, absolute or starts outside `root`, where Vitest
    measures nothing;
  - an `exclude` entry has a blank reason, or matches no file in `sources`;
  - an `exclude` entry would leave out only untested files, such as a folder
    without `/**`.
- **A run with `--coverage`**, when:
  - any file is below 100%;
  - no file was measured at all.
- **Run the gate over the whole repo, with neither of these flags**, since
  either can let a run pass that checked little or nothing:
  - `--project <name>` measures the globs from that project's own root;
  - `--coverage.reporter` replaces the config's reporters, the one that fails a
    run with no file measured included.

## 🚪 Covering a script

- V8 coverage doesn't follow a child process, so a script the tests only run
  with `node` reads 0%.
- Keep its logic in a module the tests import, and make the script a thin entry:

```ts
// src/main.ts
import { main } from "./cli.ts";

process.exitCode = await main(process.argv.slice(2));
```

- Then leave only the entry out, with its reason, as in [Use](#-use).

## 🗂️ Workspaces

- Pass `projects` in place of `tests`. Coverage stays at the root, since Vitest
  ignores a `coverage` block inside a project.
- **Write each project out as an object with its own `include`.** One given as a
  folder doesn't inherit the root's test globs, so a stray `*.test.ts` in its
  data runs.
- **Only `*.test.*` and `*.spec.*` files and the root's own Vitest or Vite
  config are left out of coverage by themselves**; anything else `sources`
  matches that you don't want measured, such as a type test or a package's
  `vitest.config.ts`, goes in `exclude` with a reason.

## ➕ Other settings

- Add any other Vitest setting with Vitest's own `mergeConfig`:

```ts
import { mergeConfig, type ViteUserConfig } from "vitest/config";

import { createConfig } from "@jjloneman/jj-kit-vitest-config";

const CONFIG: ViteUserConfig = mergeConfig(
  createConfig({
    root: import.meta.dirname,
    sources: ["src/**/*.ts"],
    tests: ["src/**/*.test.ts"],
  }),
  { test: { testTimeout: 60_000 } }
);

export default CONFIG;
```

- It can also lower a threshold or change what's measured, which the config
  doesn't check.
- **Why it works this way** is in
  [How the shared Vitest config gates coverage](https://github.com/jjloneman/jj-kit/blob/main/docs/decisions/vitest-config.md).
