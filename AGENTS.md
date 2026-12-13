# 🤖 AGENTS.md

- Conventions for any AI agent (or human) working in this repo.
- Read top to bottom before editing.
- **Keep this file under 24,576 bytes** (`pnpm agents:size`), since Codex stops
  reading AGENTS.md files at 32 KiB combined: a new rule goes here in one line,
  and its procedure or reasoning in
  [Maintaining jj-kit](docs/references/maintaining.md) or a record.

## 🎯 Purpose of this repo

- **jj-kit is the owner's shared repo kit**: the lint, format, TypeScript, git
  hook, changelog and CI setup every one of their repos inherits instead of
  copying.
  - See [README.md](README.md) and the roadmap, [#1].
- **A public pnpm-workspace monorepo** of npm packages under
  `@jjloneman/jj-kit-*`, each versioned on its own, plus composite GitHub
  Actions.
- **It's public**, so nothing here names or links a private repo: not code,
  docs, commits, issues or PRs; write "a personal project" instead.
- **Until each package or action ships, the root runs on files copied from
  okf-tools.** Each copied file opens with a header naming the issue that
  replaces it: keep that header when editing one, and give any new copy the
  same.

## 🗂️ Project layout

- [Architecture](docs/references/architecture.md) describes each package and
  action, and [Maintaining jj-kit](docs/references/maintaining.md#layout) the
  finer points.
- `actions/<name>/` — one composite GitHub Action each, with its `action.yml`
  and a private `package.json`, so Changesets versions, changelogs and tags it
  (see [How the actions are versioned](docs/decisions/action-versions.md)):
  `pack-release/`, `require-changeset/`, `setup/` and `version-or-release/`.
  - `lib/` is code the two TypeScript actions share, imported by relative path
    (`../../lib/src/…`), since a consumer's runner has no `node_modules`; it
    isn't an action.
  - An action's own logic is zero-dependency TypeScript in its `src/`, which
    Node runs unbuilt, so it keeps `.ts` import specifiers.
- `packages/<name>/` — one npm package each, with its own `package.json` and
  `tsconfig.json`, built with its own `tsdown.config.ts` unless it ships JSON
  only: `changesets-changelog/`, `eslint-config/`, `eslint-plugin/`,
  `git-hooks/`, `prettier-config/` and `tsconfig/`.
  - **jj-kit dogfoods them from source:** the root's `.changeset/config.json`,
    `eslint.config.ts`, `prettier.config.ts`, `.githooks/` and `tsconfig.json`s
    load the packages' source, with no build.
  - **A built package that another kit package or a root config imports by name
    points its `exports` at `src/`**, and `publishConfig` swaps in `dist/`;
    `publishConfig.exports` repeats `./package.json`, and its `lint:package`
    runs `attw` on a `pnpm pack` tarball (see
    [Packages](docs/references/maintaining.md#packages)).
  - **A new ESLint rule adds its own
    `packages/eslint-plugin/docs/rules/<rule>.md` page and a row in the plugin
    README's rules table.**
  - **Every `tsconfig.json` in jj-kit extends `jj-kit-tsconfig`'s `lib.json` and
    `node.json`**, through a `workspace:*` dev dependency, except
    `jj-kit-tsconfig`'s own, which extends them by relative path.
- `docs/decisions/` and `docs/references/` — the repo's own OKF bundles (see
  [Design decisions](#-design-decisions)).
- `.changeset/` — pending changesets (see
  [Versioning & releases](#-versioning--releases)).
- `renovate/` — the Renovate presets consumers extend, read from `main`,
  unversioned, so a PR changing them takes an empty changeset.
- `.github/`, `.githooks/` and the root configs are listed in
  [Layout](docs/references/maintaining.md#layout); `pnpm-workspace.yaml` holds
  the `catalog` and the [moratorium](#-7-day-dependency-moratorium).

## 🎨 Code style

- **`jj-kit-eslint-config` enforces most of this section**, and `pnpm lint:fix`
  fixes what it can; its
  [README](packages/eslint-config/README.md#-what-it-turns-on) lists what's on.
- **Strict TypeScript:** no `any`; exported functions declare their return type
  (`isolatedDeclarations` enforces it); `type` over `interface`; a module is
  imported once, its types marked inline, as `import { type A, b }`, and an
  import of types alone is `import type`.
- **A `catch` binding is `unknown`**: narrow it with `instanceof` and `typeof`,
  never cast it.
- **Function parameters**: one positional parameter is fine; with two or more,
  take a single object with sorted keys.
- **Named functions are `function` declarations**; arrows are for callbacks and
  closures.
- **Braces always**, even around a one-line `if` body.
- **A multi-line expression statement gets blank lines around it**, such as a
  `vi.mock(…)` or an `expect(…)` that wraps, as
  `padding-line-between-statements`' `multiline-expression` does; declarations
  and imports stay grouped.
- **An unused name keeps a `_` prefix** rather than being dropped, such as
  `const [_file, args] = call`.
- **Semantic names:** module constants are `SCREAMING_SNAKE_CASE`; boolean names
  read as questions, opening with an auxiliary verb (`is`, `has`, `should`,
  `can`, …).
- **Lexicographic ordering** of everything perfectionist's
  `recommended-alphabetical` preset sorts.
- **80 columns** for code, comments and Markdown; `jj-kit/max-comment-length`
  fails a longer comment, YAML's too, unless no wrap fits, and has no fix.
- **A regex that would run past 80 columns is built from named pieces**:
  doc-commented `String.raw` constants, joined in a `new RegExp(…)`, as
  `no-dotted-jsdoc-param.ts`'s `DOTTED_PARAM` is, since Prettier never wraps a
  regex or a string.
  - `jj-kit/max-regex-length` enforces it; `pnpm lint:fix` splits a long
    alternation into one `String.raw` piece per line, which you name.
- **Every README has a `## 📖 Table of contents`** right after its intro,
  linking each `##` and `###` heading with GitHub's exact anchor, such as
  `#-install` for `## 📦 Install`; `⚙️` carries an invisible U+FE0F into its
  anchor.
- **Markdown is bullets and sub-bullets**, not prose paragraphs: write each
  bullet as one line and let `pnpm format` wrap it at 80, frontmatter included;
  tables, URLs and inline code stay long, and changesets (`.changeset/*.md`, not
  its `README.md`) aren't wrapped (see
  [How Markdown is wrapped](docs/decisions/markdown-wrap.md)).
- **An issue or PR number in a Markdown file is a reference-style link**,
  `[#10]`, defined once at the bottom as
  `[#10]: https://github.com/jjloneman/jj-kit/issues/10`, or `/pull/<n>` for a
  PR; leave numbers in frontmatter and code as they are, and link another repo's
  to it, as `[safe-fns#190]`.
- **Comments say only _why_.**
  - A comment of three lines or more is a `/* … */` block with a `*` on each
    line, never stacked `//` lines, and opens with one prose sentence, then `-`
    bullets; `jj-kit/long-comment-block` enforces the block, and `pnpm lint:fix`
    converts stacked lines.
  - Once any bullet wraps, blank lines separate them all.
  - Put a blank line before a comment unless it's the first thing in its block.
  - A comment between two imports takes the same blank line above it and none
    below, even above a group's first import; an `eslint-disable-next-line`
    directive may go without.
- **American English** in all prose.

### TSDoc conventions

- **A doc comment on every function**, exported or not, with an `@returns` when
  it returns a value.
- **Every property of a named type gets its own doc comment**, on one line when
  it fits within 80 columns, `@example` included.
- **A positional parameter gets an `@param` tag**, written `@param name - text`,
  as is a `@typeParam`; `tsdoc/syntax` fails one without the hyphen.
- **Document a destructured object parameter on its type literal's properties**,
  never with a dotted `@param options.key`, since an editor shows a property's
  comment at the call site; `jj-kit/no-dotted-jsdoc-param` enforces it.
- **A literal `{`, `}`, `<`, `>` or `@` in a doc comment, such as a scoped
  package name's, goes inside a code span or a fenced block**, an `@example`
  included, since `tsdoc/syntax` reads a bare one as a tag; an inline tag such
  as `{@link greet}` keeps its own braces.

### Key order

- **JSON and YAML keys are alphabetized at every level**; `jsonc/sort-keys` and
  `yml/sort-keys` enforce it, and `pnpm lint:fix` sorts them.
- **`package.json` opens with `name`, `version` and `description`**, then the
  rest alphabetized; `exports`, `imports` and `typesVersions` keep their order
  at any depth, since the first match wins.
- **In a YAML list, a blank line separates an item that's an object with more
  than one key from its neighbors**, such as a workflow step with `with:`;
  single-key items may sit together.
  - `jj-kit/multi-key-item-spacing` enforces it, and `pnpm lint:fix` adds the
    blank line, except right after a `|+` block scalar.
- **GitHub YAML stays alphabetized too, except a few pinned keys**, in
  `.github/**/*.{yml,yaml}`, `action.{yml,yaml}` and
  `actions/*/action.{yml,yaml}`: identity and the conditions on whether it runs
  first, the long block last, such as a workflow's `name`, `run-name`, `on`,
  then the rest, then `jobs`.
  - `pnpm lint:fix` applies the pins `jj-kit-eslint-config`'s
    `src/github-yaml.ts` sets for workflows, jobs, steps, actions and issue
    forms;
    [How GitHub YAML keys are ordered](docs/decisions/github-yaml-order.md)
    lists each with its reason.

## ✍️ Commit conventions

- **[Conventional Commits v1.0.0](https://www.conventionalcommits.org/en/v1.0.0/)
  with a gitmoji after the colon**: `<type>(<scope>): <gitmoji> <subject>`.
- **The subject is imperative and fully lowercase** after the prefix, names and
  acronyms included.
- **A body, when needed, is `-` bullets**, not prose.

| Type       | Gitmoji | Use for                              |
| ---------- | ------- | ------------------------------------ |
| `build`    | 🛠️      | the build system and typecheck setup |
| `chore`    | 🔧      | config and tooling                   |
| `chore`    | 🧹      | housekeeping                         |
| `chore`    | ⬆️      | dependency bumps                     |
| `ci`       | ☁️      | CI and workflows                     |
| `docs`     | 📝      | documentation                        |
| `feat`     | ✨      | a new feature                        |
| `fix`      | 🔧      | a bug fix                            |
| `perf`     | ⚡️      | performance                          |
| `refactor` | 🏗️      | a refactor                           |
| `revert`   | ⏪️      | reverting an earlier commit          |
| `style`    | 🎨      | formatting only, no behavior change  |
| `test`     | 🧪      | tests                                |

- **The scope names a package without its prefix**
  (`feat(eslint-config): ✨ …`), or the area touched (`repo`, `ci`, `deps`).
- **Dependency bumps:** `chore(deps): ⬆️ bump <package> from <x> to <y>`, or
  `chore(deps-dev): ⬆️ …` for dev dependencies.
- **Branches** are `<prefix>/gh-<n>-<slug>`, such as
  `chore/gh-12-changesets-release-okf-agent-docs`: the prefix is `feature/`,
  `bugfix/`, `release/`, or `chore/` for everything else; `<n>` is the issue,
  and the slug is kebab-case.
- **PRs are squash-merged**, so the PR title becomes the commit on `main`; it
  matches the issue's title.
- **`main` is protected** by
  [.github/rulesets/main.json](.github/rulesets/main.json): a squash-merged PR,
  resolved review threads and every CI job passing, with no force pushes or
  deletion; after editing it, reapply it, as
  [The ruleset](docs/references/maintaining.md#the-ruleset) says.

## 🏷️ Labels and the AI banner

- **Issues and PRs are assigned to `jjloneman`** and labeled by kind, spelling
  the emoji-prefixed labels exactly:
  - `✨ feature`, `🐞 bug`, `📝 documentation`, `📦 dependencies`, `🔧 tooling`,
    `🤖 ci`;
  - `🚀 release` is the version PR's, added by `release.yml`;
  - `🗺️ tracking` is for the roadmap and other tracking issues.
- **Bugs use 🐞**, in labels and headings; a `fix` commit keeps 🔧.
- **AI-written text on GitHub opens with a disclaimer banner**:
  `> **🤖 Disclaimer**: This description was generated with AI. (**Model**: _<model name and version>_)`;
  a comment says "comment" in place of "description".

## 🧪 Testing

- **`pnpm test` runs every package's tests** as one Vitest workspace from the
  root.
  - It needs mikefarah's `yq` v4 and bash 4 or later on `PATH`, as GitHub's
    Ubuntu runners have, for the test that runs `check-action-pins.sh`.
  - **A project is named after its package's `name`, not its folder:** run one
    with `pnpm test --project @jjloneman/jj-kit-prettier-config`, since
    `--project prettier-config` matches none; each folder under `actions/` is
    named after itself, except `actions/lib`, which is `actions-lib`.
- **`pnpm test:coverage` adds the gate:** **100%** statements, branches,
  functions, and lines across `actions/*/src` and `packages/*/src`.
- A branch nothing can reach is dead code to delete, not a line to exempt; no
  coverage-ignore comments.
- **Test data is fabricated.** Never copy a real repo's files into a test.
- **`vi.mock` takes `import("<module>")`, not the module's path as a string**,
  so the factory's return is typed against the real module.
- **Shape:** `describe("<unit>")` → `test("<scenario>")`.
  - `// Given` / `// When` / `// Then` comments, each followed by a hyphen and
    what that phase holds; each is its own comment, so three stacked phases stay
    `//` lines, but one whose comment runs to three lines is a block, like any
    other.
  - Table tests name rows with `$description`.
  - An ESLint rule's tests are a `RuleTester` table instead, whose rows ESLint
    names with `name` and whose cases carry no Given/When/Then.

## ✅ Pre-commit checks

- **Run `pnpm check` before committing**, every gate CI requires except
  `🦋 Changeset`, `🔖 Versions`, `🚀 Release install` and `🔒 Actions lockfile`:
  it fixes lint and formatting, then runs `agents:size`, the typecheck, tests
  with coverage, `check-versions.test.sh`, package checks and `okf:check`; it
  rewrites files: read the diff after.
- **`pnpm install` points `core.hooksPath` at `.githooks/`**: `pre-commit` runs
  ESLint `--fix` and Prettier `--write` on the staged files and stages the
  fixes, and `pre-push` typechecks the working tree (see
  [Why git hooks ship as a package](docs/decisions/git-hooks-package.md)).
- Don't bypass the hooks (`--no-verify`) without the owner's approval.
- **ESLint's typed lint needs every `.ts` file inside a project**, through the
  nearest `tsconfig.json`: a new top-level folder of `.ts` files goes in the
  root `tsconfig.json`'s `include`, unless each package in it has its own
  `tsconfig.json`.

## 🤖 CI

- **`ci.yml` runs on every PR and push to `main`**, on Node 26;
  [Architecture](docs/references/architecture.md) lists its jobs.
- **On a PR it also runs `🦋 Changeset`**, the kit's own
  [require-changeset](actions/require-changeset/action.yml) action, which fails
  when the PR adds or edits no changeset, judged by `changeset status`'s own
  reader.
  - It skips the version PR (`changeset-release/main`) from this repo, opened by
    `github-actions[bot]`.
  - **A Renovate PR (`renovate/**` from this repo, by `jjloneman-renovate[bot]`)
    needs a changeset only when it ships a change**: a change to a versioned
    package's `dependencies`, `optionalDependencies`, `peerDependencies`,
    `engines` or entry points, a `catalog:` entry they point to included, or to
    a file it publishes, needs one bumping each such package, which the owner
    adds with `pnpm changeset`; any other file in a versioned package needs one,
    an empty one included; a dev dependency or root bump passes without. See
    [Why every PR adds a changeset](docs/decisions/changeset-every-pr.md) and
    [What the actions require of a consumer](docs/decisions/action-requirements.md).
- **jj-kit's workflows use its actions by `$/actions/<name>`**, which the runner
  reads from the running commit with no checkout, so a PR's CI runs the actions
  as that PR changes them.
- **Every third-party action in a workflow is pinned by the workflow lockfile**,
  `.github/workflows/actions.lock`, and its `uses:` is an exact tag, as
  `uses: <action>@vX.Y.Z`; a reusable workflow keeps a SHA pin.
  - **Rerun `gh actions-lock` after any pin change**, in a workflow or an
    `action.yml`, and commit the lockfile with it; never edit it by hand.
- **Every third-party action in `actions/*/action.yml` is pinned by full commit
  SHA, with its exact `vX.Y.Z` tag in a comment**, as
  `uses: <action>@<sha> # vX.Y.Z`, since a consumer with no lockfile runs
  whatever it names.
  - A pin bump in an `action.yml` changes what that action ships, so it needs a
    changeset releasing it.
  - A pin bump also updates each comment or doc that describes the current pin,
    but not dated statements or record sources.
  - `jj-kit/pinned-uses` and `.github/scripts/check-action-pins.sh` enforce the
    pins, and `pinned-uses.agreement.test.ts` runs both over one set of `uses:`
    forms: a change to how either reads `uses:` adds its fixture there.
  - See [Action pins](docs/references/maintaining.md#action-pins) and
    [How the actions' own dependencies are pinned](docs/decisions/action-pins.md).
- **Every job's and every named step's `name` opens with an emoji**, and each
  step of the kit's own actions is named; `jj-kit/emoji-job-step-names` enforces
  the emoji, a fully-qualified one, so `☁` needs U+FE0F after it, as `☁️`.
- **Every job declares its own `permissions`**, under a top-level
  `permissions: {}`.
- **Every `ci.yml` and `owner-approval.yml` job is a required check** in
  [.github/rulesets/main.json](.github/rulesets/main.json), by its display name;
  never require a job no PR runs.
  - Adding or renaming one updates `required_status_checks` and reapplies the
    ruleset: right after the merge for an added job, right before it for a
    renamed or removed one, as
    [The ruleset](docs/references/maintaining.md#the-ruleset) says.

## 🕒 7-day dependency moratorium

- **No npm dependency may enter the lockfile until it has been published for at
  least 7 days**, enforced by `minimumReleaseAge: 10080` in
  [pnpm-workspace.yaml](pnpm-workspace.yaml); pick the newest version at least 7
  days old, and downgrade rather than relax the floor.
- **The owner's own `@jjloneman/*` packages skip it**, through
  `minimumReleaseAgeExclude`; don't add a git dependency, which has no publish
  date to check.
- **Versions are pinned exactly** (`saveExact: true`).
  - A dependency more than one package uses, as a dev or a runtime dependency,
    goes in the `catalog`; the root and each action count as packages, and a
    workspace package stays `workspace:*`.
  - A peer range stays written by hand: when a catalog bump moves past one, such
    as `jj-kit-eslint-plugin`'s on `eslint-plugin-perfectionist`, raise the
    range in the same PR.
  - **One exception: a published package's runtime dependency that another of
    its dependencies or peers also requires as a dependency, not a peer**, takes
    that package's own range, so a consumer installs one copy.
  - See [Dependencies](docs/references/maintaining.md#dependencies).
- **TypeScript stays on 6.0.x** while `typescript-eslint` peers on
  `typescript <6.1.0`.
- **`typescript-eslint` moves together with `@typescript-eslint/utils`** in the
  catalog.

## 🚀 Versioning & releases

- **Releases use [changesets](https://github.com/changesets/changesets)**;
  [Releasing](docs/references/maintaining.md#releasing) gives the full release
  flow.
- **Each package is versioned on its own**, with no `fixed` or `linked` groups,
  and follows SemVer.
- **Every PR adds or edits a changeset**, and CI fails one that doesn't; the
  version PR, and a Renovate PR that ships nothing, are exempt.
  - A PR that changes what a package ships runs `pnpm changeset`, naming each
    package it bumps, the bump, and the summary for that package's
    `CHANGELOG.md`.
  - A PR that only touches tooling, tests, CI, or docs runs
    `pnpm changeset --empty`, which records no release.
  - **Name every package you want released.** A dependent kit package is bumped
    on its own only when the new version falls outside its range;
    `updateInternalDependencies: patch` only updates that range in one already
    being released.
- **Changelog lines come from `@jjloneman/jj-kit-changesets-changelog`**, loaded
  from source, so its source stays erasable syntax with `.ts` specifiers,
  importing only Node built-ins; each line takes the gitmoji and scope of the PR
  title that added the changeset (see
  [How changelog lines are built](docs/decisions/changelog-format.md)).
- **The release job installs only the root's `dependencies`**, so
  `@changesets/cli` and anything `.changeset/config.json` loads, with what it
  imports and its peers, stay in the root's `dependencies`, and
  `.changeset/config.json` keeps `"format": false`; `🚀 Release install` checks
  it on every PR.
- **Empty changesets never release**, and never block a publish (see
  [Why empty changesets don't block a publish](docs/decisions/publish-past-empty-changesets.md)).
- **The version PR's squash commit keeps its PR title as its subject**, with one
  `- release <name>@<version>` bullet per package or action it releases, then
  `Refs:` for each issue whose changesets it ships; its only trailer is GitHub's
  `Co-authored-by: github-actions[bot]`, with no Claude trailer.
- **Never use "Re-run jobs" on an old release run**: it acts on that run's
  commit; start `release.yml` on `main` from "Run workflow" instead.
- **A package's first version is published by hand** as a placeholder, before
  the first version PR that bumps it merges, so its trusted publisher can be set
  up, as
  [A package's first version](docs/references/maintaining.md#a-packages-first-version)
  says.
- **The version PR merges once the owner approves its head**
  (`🔏 Owner approval`); agents only merge it or approve a PR or run on the
  owner's own word in chat; none push to `changeset-release/main`.
- **Never hand-run a version bump or `git tag`**; the version PR owns both, and
  `🔖 Versions` fails any other PR that changes a `version`.
- `CHANGELOG.md` is in `.prettierignore`, since changesets writes it.

## 📚 Design decisions

- **Why the kit works the way it does is recorded in two OKF v0.2 bundles:**
  [docs/decisions/](docs/decisions/index.md), one file per decision, and
  [docs/references/](docs/references/index.md), reference material; each lists
  its records in its `index.md`.
- **A record's `tags` are a YAML block list**, one `- tag` per line, sorted
  alphabetically, naming every specific subject it covers, each from its
  bundle's tag vocabulary in `index.md`.
- **`pnpm okf:check`** runs okf-tools' `okf check --strict` over both bundles
  and fails on a warning too (see
  [Records](docs/references/maintaining.md#records)).
- **Base a record on the code and the closed threads**, not on memory: re-read
  the code before stating a setting or a fallback, and date-stamp facts that can
  drift ("as of 2026-11-25").
- **An agent writes a record as `status: draft`** and records itself in
  `generated`, as `<producer>/<version>` (`claude-code/<model-id>`); it never
  adds a `verified` entry on its own.
- **Never make up a date or time** in a record: read it right before writing it,
  `date -u +%Y-%m-%dT%H:%M:%SZ` for a timestamp, `date -u +%Y-%m-%d` for an "as
  of" date.
- **An agent verifies only when the owner asks**, with
  `pnpm okf:verify --yes <paths>`, naming the files, never `--changed` unless
  the owner asked for every changed record; it commits the stamp itself and
  never pushes.
- **Check a record's `verified` before changing the behavior it describes:** any
  `verified` entry means someone signed it off, so change the behavior only with
  the owner's agreement; no `verified` means an unreviewed draft.
- **Either way, update the record in the same PR as the change**, and re-stamp
  `generated` (`by` and `at`), so a signed-off record shows as changed until it
  is verified again.

## 🛑 Deleting things

- **Confirm with the owner before deleting anything the current task didn't
  create:** files; branches; issues; remote state.

[#1]: https://github.com/jjloneman/jj-kit/issues/1
