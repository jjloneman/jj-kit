---
"@jjloneman/jj-kit-eslint-config": minor
---

Publish the kit's ESLint config: `createConfig({ tsconfigRootDir })` returns a flat config with strict typed TypeScript, sorted JSON and YAML keys, `package.json` in `name`, `version`, `description` order, GitHub's YAML alphabetized except identity and conditions pinned first and the long block last, with every `uses:` pinned, and the kit's own rules, with options for ignores, JSONC files, `package.json` head keys, boolean prefixes, `main`-last scripts, `.tsx`, Vitest and a default project, and a `packageJsonOrder` helper for repos that wire `jsonc/sort-keys` themselves.
