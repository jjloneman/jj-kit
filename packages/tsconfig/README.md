# @jjloneman/jj-kit-tsconfig

<!-- jj-kit-badges:start -->

[![CI status on main](https://img.shields.io/github/actions/workflow/status/jjloneman/jj-kit/ci.yml?branch=main&label=CI&logo=githubactions&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml?query=branch%3Amain)
[![Test coverage, enforced at 100%](https://img.shields.io/badge/coverage-100%25-brightgreen?logo=vitest&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml?query=branch%3Amain)
[![npm downloads per month](https://img.shields.io/npm/dm/@jjloneman/jj-kit-tsconfig?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-tsconfig)
[![Source on GitHub](https://img.shields.io/badge/GitHub-jjloneman%2Fjj--kit-181717?logo=github&logoColor=white)](https://github.com/jjloneman/jj-kit/tree/main/packages/tsconfig)
[![Last published](https://img.shields.io/npm/last-update/@jjloneman/jj-kit-tsconfig?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-tsconfig)
[![License](https://img.shields.io/npm/l/@jjloneman/jj-kit-tsconfig?logo=opensourceinitiative&logoColor=white)](https://github.com/jjloneman/jj-kit/blob/main/LICENSE)
[![Node.js engine range](https://img.shields.io/node/v/@jjloneman/jj-kit-tsconfig?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![npm version](https://img.shields.io/npm/v/@jjloneman/jj-kit-tsconfig?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-tsconfig)
[![Design decisions in OKF](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2Fjjloneman%2Fjj-kit%2Fmain%2Fdocs%2Fdecisions%2Findex.md&search=okf_version%3A%20%22%28.%2A%29%22&replace=v%241&label=%F0%9F%93%9A%20OKF)](https://github.com/jjloneman/jj-kit/blob/main/docs/decisions/tsconfig-split.md)
[![TypeScript peer range](https://img.shields.io/npm/dependency-version/@jjloneman/jj-kit-tsconfig/peer/typescript?label=peer%20TypeScript&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Provenance signed](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40jjloneman%2Fjj-kit-tsconfig%2Flatest&search=%22predicateType%22%3A%22https%3A%2F%2Fslsa%5C.dev%2Fprovenance%2Fv%5B0-9%5D%2B%22&replace=signed&label=provenance&color=brightgreen&logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-tsconfig)
[![Unpacked size](https://img.shields.io/npm/unpacked-size/@jjloneman/jj-kit-tsconfig?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-tsconfig)

<!-- jj-kit-badges:end -->

- Shared `tsconfig` bases, split by how the code runs, following the TypeScript
  handbook's
  [Choosing Compiler Options](https://www.typescriptlang.org/docs/handbook/modules/guides/choosing-compiler-options.html)
  templates.
- Part of [jj-kit](https://github.com/jjloneman/jj-kit), my shared repo kit.

## 📖 Table of contents

- [📦 Install](#-install)
- [🧩 Bases](#-bases)
- [🔧 Use](#-use)

## 📦 Install

- TypeScript 6, and `@types/node` for `node.json` and `lib.json`.

```sh
pnpm add --save-dev --save-exact @jjloneman/jj-kit-tsconfig
```

## 🧩 Bases

| File           | For                                                           | Module settings                    |
| -------------- | ------------------------------------------------------------- | ---------------------------------- |
| `base.json`    | The strict checks every project shares; the others extend it  | none                               |
| `node.json`    | Code Node runs directly under type stripping, such as scripts | `nodenext`, `.ts` imports, no emit |
| `bundler.json` | Code a bundler builds, such as a web app                      | `esnext` with `bundler`, no emit   |
| `lib.json`     | A published package, built to `dist/` by tsdown or tsc        | `nodenext`, `isolatedDeclarations` |

- **`base.json`** sets `strict`, `noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `erasableSyntaxOnly` and
  `skipLibCheck`, with `target` and `lib` at `es2025` for Node 26.
- **`node.json` and `lib.json` load Node's types**, since TypeScript 6 loads
  none by default; `bundler.json` loads none.
- **Why each option is set** is in
  [The tsconfig bases, option by option](https://github.com/jjloneman/jj-kit/blob/main/docs/references/tsconfig-options.md).

## 🔧 Use

- Extend the base that fits, and keep the paths in your own config, since
  `include`, `outDir` and `rootDir` resolve against the file that sets them:

```json
{
  "extends": "@jjloneman/jj-kit-tsconfig/node.json",
  "include": ["src", "*.config.ts"]
}
```

- Then delete the options the base already sets, keeping only your repo's own.
- **Compose two with an `extends` array**, later ones winning, such as a package
  whose source Node also runs directly:

```json
{
  "extends": [
    "@jjloneman/jj-kit-tsconfig/lib.json",
    "@jjloneman/jj-kit-tsconfig/node.json"
  ],
  "include": ["src"]
}
```

- **`node.json` and `lib.json` need `"type": "module"`** in the project's
  `package.json`: under `nodenext`, `verbatimModuleSyntax` rejects importing or
  exporting a value in a CommonJS file (TS1295, TS1287).
- **A `lib.json` package that tsdown builds sets `noEmit: true`**, unless it
  also extends `node.json`, or a plain `tsc` typecheck writes `.js` and `.d.ts`
  files beside its sources.
- **A `lib.json` package that emits with tsc sets `outDir` and `rootDir`**;
  TypeScript 6 reports TS5011 when `outDir` is set without `rootDir`.
- **A web app on `bundler.json` adds `"dom"` to `lib`**, as `["es2025", "dom"]`;
  TypeScript 6's `dom` includes the iterable DOM types.
- **A package that supports a Node older than 26** lowers `target` and `lib` to
  match, and keeps `@types/node` at its own floor; no base pins one.
