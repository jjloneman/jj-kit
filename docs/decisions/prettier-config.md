---
type: Decision
title: "What the shared Prettier config holds"
description:
  "`jj-kit-prettier-config` ships the settings every copy shared, with its
  plugins as imported modules so pnpm consumers can load them,
  `prettier-plugin-sh` kept to shell files, named `OVERRIDES` and `PLUGINS`
  exports to add to, a Markdown wrap at 80 columns that a repo can turn off, and
  a `createZshConfig` variant; it leaves `package.json` order to ESLint."
tags:
  - consumers
  - dogfooding
  - formatting
  - jj-kit-prettier-config
  - markdown
  - pnpm
  - pre-commit
  - prettier
  - shell
sources:
  - id: prettier-cli
    resource: https://prettier.io/docs/cli#--ignore-unknown
    title: Prettier docs, CLI, --ignore-unknown
  - id: prettier-overrides
    resource: https://prettier.io/docs/configuration#configuration-overrides
    title: Prettier docs, Configuration Overrides
  - id: prettier-plugin-languages
    resource: https://prettier.io/docs/plugins#languages
    title: Prettier docs, Plugins, languages
  - id: prettier-plugins
    resource: https://prettier.io/docs/plugins#using-plugins
    title: Prettier docs, Using Plugins
status: stable
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-24T19:18:45Z" }
verified:
  - { by: "human:jjloneman", at: "2026-11-30T20:43:58Z" }
  - { by: "human:jjloneman", at: "2026-12-24T22:37:38Z" }
---

# What the shared Prettier config holds

- The owner's repos each copied a Prettier config, and the copies had drifted:
  some added `prettier-plugin-packagejson`, some wrapped Markdown, some parsed
  scripts as zsh.
- `jj-kit-prettier-config` replaces the copies with one package ([#7]).

## Decision

- **As of 2026-11-28, the base holds what every copy shared**, and since
  2026-12-24 the Markdown wrap too (see below):
  - `trailingComma: "es5"`;
  - `prettier-plugin-sh`, kept to shell files (see below);
  - `parser: "sh"` for extensionless files in `.githooks/`;
  - `trailingComma: "none"` for every extension Prettier parses as JSONC, such
    as `*.jsonc` and `*.code-workspace`, checked against Prettier's
    `getSupportInfo()` by a test.
  - **Rejected: listing `tsconfig.json` and `.vscode/*.json`**, as the copies
    did: as of 2026-11-28, Prettier 3.10 parses them with `json`, which never
    prints trailing commas, so the entries did nothing.
- **Plugins are imported modules, not names**[^prettier-plugins].
  - Checked in a scratch pnpm consumer of a packed config package: the name
    `prettier-plugin-sh` failed with `Cannot find package`, since pnpm's strict
    `node_modules` doesn't expose a dependency's own dependencies; the imported
    module formatted a hook.
  - **Rejected: names plus `public-hoist-pattern`**, which would push a pnpm
    setting into every consumer.
- **As of 2026-11-30, the base keeps `prettier-plugin-sh` to its sh-family
  languages** ([#46]): `Shell`, `Alpine Abuild`, `Gentoo Ebuild`,
  `Gentoo Eclass`, `OpenRC runscript` and `husky`.
  - The plugin's 0.20.2 also lists ignore files, `.env`, `.properties`, `.vcf`,
    `.ics`, `.ical`, `CODEOWNERS`, `.gitattributes`, `hosts`, `.nvmrc`,
    `.node-version`, `.ackrc`, `.rspec`, `.yardopts`, `mocha.opts`,
    `jvm.options`, `*.vmoptions`, pkg-config's `.pc` and `.pc.in`,
    `.tm_properties`, Nushell, Tcsh and Dockerfiles as its languages, and
    Prettier infers a parser from a plugin's
    languages[^prettier-plugin-languages].
  - Formatting those through the shell printer corrupts some: checked by run
    with Prettier 3.10.1, a `.env.local` line `URL=http://x?a=1&b=2` came out
    split at the `&`, and a `.csh` file failed to parse.
  - The base passes on a copy of the plugin with the other languages filtered
    out, and its parsers, printers and options whole, so an override's
    `parser: "sh"`, `./zsh`'s included, still works.
  - A dropped file gets no parser: `prettier --write .` and the kit's pre-commit
    hook skip it, and naming it on the command line fails unless
    `--ignore-unknown` is passed[^prettier-cli]; checked by run.
  - `Shell` keeps its shebang interpreters, so an extensionless script starting
    `#!/usr/bin/env bash` still formats as shell; checked by run.
  - A test pins the plugin's whole language list, split into kept and dropped,
    so a plugin release that adds a language fails until someone sorts it.
  - **Rejected: keeping Dockerfiles**, which the plugin formats with
    `@reteps/dockerfmt` rather than the shell printer: it's pre-1.0, it falls
    back to the shell printer when it fails, and no copy asked for it; a
    consumer opts in with an override that sets `parser: "dockerfile"`, which a
    test checks.
  - **Rejected: `.prettierignore` guidance for consumers**, a list every repo
    repeats and lets drift from the plugin's.
  - **Rejected: keeping the plugin whole and documenting it**, since the `.env`
    run shows it isn't harmless.
  - **Rejected: filtering on the plugin's `group: "Shell"`**, which takes in
    Tcsh and leaves out `Shell` and `husky`.
- **`husky` keeps only files with no dot in their name**, since its
  `isSupported` claims any file directly in `.husky/`, so a dropped kind of file
  put there, such as husky 8's `.husky/.gitignore` or a `.husky/.env`, would
  otherwise still go to the shell printer; checked by run.
  - A hook such as `.husky/pre-commit` has no dot, and husky 9's
    `.husky/_/.gitignore` isn't directly in `.husky/`.
- **Within `Shell`, the base also drops the names that aren't sh**: csh's
  `.cshrc`, `cshrc`, `.login` and `login`, tmux's `.tmux.conf`, `tmux.conf` and
  `.tmux`, `.cgi` and `.fcgi`, which are as often Perl or Python, `.flaskenv`, a
  dotenv file, `.bash_history`, and `9fs`, `man` and the `rc` interpreter, from
  Plan 9's rc shell.
  - That they're Plan 9 rc scripts is assumed from their names, not checked;
    none is a file the kit's repos hold.
  - `.tmux` goes too, though a tmux plugin's `*.tmux` entry point is a shell
    script, as TPM's plugin layout has it (unchecked): a tmux config may take
    the name, and a `tmux` Markdown fence would match it; skipping the plugin
    script costs less than rewriting a config.
  - A Perl `.cgi` fails to parse as sh; checked by run.
  - It filters each kept language's `aliases`, which a fence's tag matches, as
    well as its extensions, filenames and interpreters, and freezes all four.
  - A test pins every alias, extension, filename and interpreter the kept
    languages match, so a plugin release that adds one fails until someone sorts
    it.
  - **Rejected: keeping `Shell` whole**, since a `.flaskenv` splits at `&` as a
    `.env` does, and a `.cshrc` fails to parse; checked by run.
  - **Rejected: freezing the plugin's `parsers`, `printers` and `options`**:
    they're the plugin module's own objects, shared with anything else that
    imports it, so the copy passes them on as they are.
- **Markdown fences follow the same languages**, since Prettier finds a fence's
  parser by its language name, alias or extension; checked by run.
  - A `sh`, `bash` or `zsh` fence is still formatted as shell; a `gitignore`,
    `dockerfile`, `env` or `tmux` fence keeps its text.
- **A consumer that also lists `prettier-plugin-sh` by name gets every language
  back**, since Prettier merges all plugins' languages; the README says not to.
- **`OVERRIDES` and `PLUGINS` are named exports, frozen down to each override's
  `options`**, and the default export holds its own copies with both fields
  always set.
  - Setting `overrides` or `plugins` replaces the base's, so a consumer spreads
    these to keep them.
  - **Rejected: the default export alone**, where every consumer writes
    `...(base.overrides ?? [])`, and forgetting it drops the base silently.
  - **Rejected: a `defineConfig` merge helper**, more API than a two-field
    spread needs.
- **`createZshConfig({ files })`, from `./zsh`, adds one last override**:
  `parser: "sh"` with `sh-syntax`'s `LangVariant.LangZsh`.
  - Last, since a later override wins where two match: checked by run, as
    Prettier's docs don't say[^prettier-overrides].
  - `sh-syntax` is a dependency with `^0.7.0`, `prettier-plugin-sh` 0.20.2's own
    range, not an exact pin, so a consumer's install resolves one copy.
    - An exact 0.7.0 would install a second copy once a 0.7.1 ships, since the
      plugin's range would take the newer one; the kit's zsh number would then
      come from a different copy than the parser that reads it.
    - That the package manager dedupes the two identical ranges is assumed, not
      checked: as of 2026-11-28, 0.7.0 is the only 0.7.x on npm.
    - **Rejected: an exact pin**, the repo's default, since jj-kit's lockfile
      never reaches a consumer.
    - **Rejected: importing `sh-syntax` from the plugin's own folder** with
      `createRequire`, which guarantees one copy but ties the kit to the
      plugin's layout.
  - **Rejected: hard-coding the variant's number**, since 0.7.0 types `LangZsh`
    as `number`, not a literal.
- **`package.json` key order is left to ESLint**, so the base leaves out
  `prettier-plugin-packagejson`.
  - The owner chose on 2026-11-28 that ESLint owns it, with `name`, `version`
    and `description` first, then alphabetical, as it already sorts every other
    JSON and YAML file; [#10] carries that order.
  - **Rejected: the plugin in the base.** It reorders jj-kit's manifests into
    sort-package-json's grouped order, which the owner disagrees with and which
    ESLint's sort would fight.
- **The base wraps Markdown at `printWidth`, for every repo**, which the owner
  chose on 2026-12-24 ([#263]); [How Markdown is wrapped](markdown-wrap.md) has
  the override and what it leaves out.
  - A repo turns it off, leaves a folder out or wraps only one with a later
    `proseWrap` override; a top-level `proseWrap` doesn't, since an override
    wins over it. Each was checked by run from the packed package, with Prettier
    3.10.1, 3.10.3 and 3.6.0, the peer range's floor.
  - **Rejected: `proseWrap` left to each repo**, the choice from 2026-11-28 to
    2026-12-24, when the copies wrapped all Markdown, one folder, everything, or
    nothing. A repo that re-exported the base got no wrap and no warning, and
    one did while its docs said its Markdown was wrapped.
  - **Rejected: an export each repo turns on**, since forgetting it leaves the
    same silent gap; a reminder from `jj-kit-doctor` speaks up only when someone
    runs it.
  - **Rejected: a `createConfig({ markdown: false })` option**, more API than an
    override that does the same.
  - It shipped as a minor with no breaking mark, as `jj-kit-eslint-config` 0.3.0
    did when it began reporting long comments: either can fail a repo's checks
    until one command is run.
- **jj-kit loads the package's `src/index.ts` by relative path**, as it loads
  the changelog formatter, so formatting and the pre-commit hook need no build.
  - **Rejected: a `workspace:*` dependency by name**, whose `exports` point at
    `dist/`, which a fresh clone lacks.

## Why

- A base that holds only the shared settings can be adopted without a diff in
  repos that agree, and a repo's own taste stays a few visible lines in its own
  config.
- The Markdown wrap is the exception: a missing wrap goes unnoticed, while an
  unwanted one shows in the first diff and takes one override to turn off.
- Imported plugins are the one form that works under every package manager.
- A formatter that rewrites a file it doesn't understand is worse than one that
  skips it, and skipping is what Prettier already does for every other file type
  it doesn't know.

## Consequences

- A consumer deletes its own `prettier-plugin-sh` and `sh-syntax`.
- A consumer whose Prettier formatted its ignore files, `.env` files or
  Dockerfiles through the plugin stops formatting them; one that wants
  Dockerfiles back adds the override.
- A consumer that didn't wrap its Markdown sees it rewrapped on its next
  `pnpm format`, or turns the wrap off.
  - Checked on 2026-12-24, 4 of the 8 consumers with a local checkout would see
    a change: three that wrapped none, and one that leaves a folder out.
  - With no format check in CI, nothing fails: the pre-commit hook rewraps each
    file as it's next staged, so the update's own commit should reformat.
- A consumer's copied override that leaves a folder out stops doing so, since
  the base wraps that folder first; a `preserve` override for the folder
  replaces it.
- A tool that names files to Prettier, such as lint-staged, needs
  `--ignore-unknown`, or it fails on a staged `.gitignore`.
- A repo that wants `prettier-plugin-packagejson` installs it and lists it by
  name after `...PLUGINS`; a direct dependency resolves.
- A bump of `prettier-plugin-sh` that changes its `sh-syntax` range changes the
  kit's range with it; the zsh tests fail if the variant number no longer means
  zsh to the plugin.

## Links

- [#7], which added the package.
- [#10], which carries the `package.json` order into the kit's ESLint config.
- [#45], which renames the package to `@jjloneman/jj-kit-prettier-config`.
- [#46], which keeps `prettier-plugin-sh` to shell files.
- [#263], which moves the Markdown wrap into the base.

[^prettier-cli]:
    The docs say `--ignore-unknown` ignores files that match no parser.

[^prettier-plugin-languages]:
    The docs describe a plugin's `languages` as the definitions Prettier matches
    a file's extension, filename or interpreter against.

[^prettier-plugins]:
    Prettier's docs show a config file importing a plugin and listing the
    module.

[^prettier-overrides]:
    The docs describe `overrides` and how `files` match, but not which of two
    matching overrides wins.

[#7]: https://github.com/jjloneman/jj-kit/issues/7
[#10]: https://github.com/jjloneman/jj-kit/issues/10
[#45]: https://github.com/jjloneman/jj-kit/issues/45
[#46]: https://github.com/jjloneman/jj-kit/issues/46
[#263]: https://github.com/jjloneman/jj-kit/issues/263
