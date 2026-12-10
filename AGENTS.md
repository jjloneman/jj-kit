# 🤖 AGENTS.md

- Conventions for any AI agent (or human) working in this repo.
- Read top to bottom before editing.

## 🎯 Purpose of this repo

- **jj-kit is the owner's shared repo kit**: the lint, format, TypeScript, git
  hook, changelog and CI setup every one of their repos inherits instead of
  copying.
  - See [README.md](README.md) and the roadmap, [#1].
- **A public pnpm-workspace monorepo** of npm packages under
  `@jjloneman/jj-kit-*`, each versioned on its own, plus composite GitHub
  Actions.
- **It's public**, so nothing here names or links a private repo: not code,
  docs, commits, issues or PRs.
  - Write "a personal project" instead.
- **Until each package or action ships, the root runs on files copied from
  okf-tools.**
  - Each copied file opens with a header naming the issue that replaces it.
  - Keep that header when editing one, and give any new copy the same.

## 🗂️ Project layout

- `actions/<name>/` — one composite GitHub Action each, with its `action.yml`
  and a private `package.json`, so Changesets versions, changelogs and tags it
  (see [How the actions are versioned](docs/decisions/action-versions.md)).
  - `pack-release/` — decides whether a release run versions, publishes or does
    nothing, and builds and packs it without write access.
  - `require-changeset/` — fails a PR that adds no changeset.
  - `setup/` — installs pnpm, Node and the frozen-lockfile dependency tree; the
    prelude every CI job shares, with no code of its own.
  - `version-or-release/` — keeps the version PR open, or publishes what
    `pack-release` packed, with no code of its own beyond
    `resolve-changesets-cli.sh`, its check that the CLI resolves, which `ci.yml`
    runs too.
  - `lib/` — code the two TypeScript actions share, such as annotations, reading
    the release plan and the Node check; not an action.
    - The actions import it by relative path (`../../lib/src/…`), since a
      consumer's runner has the whole repo at the pinned SHA but no
      `node_modules`.
    - `pack-release` and `require-changeset` each depend on it as `workspace:*`,
      so a release of `lib` also releases both; `setup` and `version-or-release`
      don't use it.
  - An action with logic of its own keeps it as zero-dependency TypeScript in
    its `src/`, with its own `tsconfig.json`, which Node runs unbuilt under type
    stripping, so it keeps `.ts` import specifiers.
- `packages/<name>/` — one npm package each, with its own `package.json` and
  `tsconfig.json`, built with its own `tsdown.config.ts` unless it ships JSON
  only.
  - **A built package that another kit package or a root config imports by name
    points its `exports` at `src/`**, and `publishConfig` swaps in `dist/` for
    `exports` and `types` when pnpm packs it, so nothing in the workspace needs
    a build first.
    - `publishConfig.exports` replaces the whole object, so it repeats
      `./package.json`.
    - Its `lint:package` runs `attw` on a `pnpm pack` tarball, since
      `attw --pack` runs `npm pack`, which ignores `publishConfig`.
    - See
      [What the shared ESLint config holds](docs/decisions/eslint-config.md).
  - `changesets-changelog/` — `@jjloneman/jj-kit-changesets-changelog`, the
    gitmoji changelog formatter, which jj-kit's own `.changeset/config.json`
    loads from source.
  - `eslint-config/` — `@jjloneman/jj-kit-eslint-config`, the shared flat ESLint
    config, `createConfig(options)`, which jj-kit's own `eslint.config.ts` loads
    from source; its tests lint fabricated files in a temp folder with its own
    `tsconfig.json`.
  - `eslint-plugin/` — `@jjloneman/jj-kit-eslint-plugin`, the kit's own ESLint
    rules under the `jj-kit/` namespace, `pinned-uses` included, which
    `jj-kit-eslint-config` and jj-kit's own `eslint.config.ts` load from source.
    - Each rule's docs page is its own `docs/rules/<rule>.md`, which its
      `meta.docs.url` names through `ruleDocsUrl` and the README's rules table
      links in one row, so a new rule adds a page and a row.
  - `git-hooks/` — `@jjloneman/jj-kit-git-hooks`, the `jj-kit-pre-commit` and
    `jj-kit-pre-push` commands, which jj-kit's own `.githooks/` run from source;
    its tests run real git, ESLint and Prettier in scratch repos.
  - `prettier-config/` — `@jjloneman/jj-kit-prettier-config`, the base Prettier
    config and its `./zsh` variant, which jj-kit's own `prettier.config.ts`
    loads from source; its tests format fabricated files through a scratch
    folder's `prettier.config.ts`.
  - `tsconfig/` — `@jjloneman/jj-kit-tsconfig`, the shared `tsconfig` bases,
    JSON only, with no build; its tests write fixture projects to a temp folder
    and run tsc over them.
  - **Every `tsconfig.json` in jj-kit extends `jj-kit-tsconfig`'s `lib.json` and
    `node.json`**, through a `workspace:*` dev dependency, except
    `jj-kit-tsconfig`'s own, which extends them by relative path.
    - `lib.json` brings `isolatedDeclarations`, which enforces the declared
      return types in [Code style](#-code-style); no ESLint rule does.
    - `node.json` brings `nodenext` and `.ts` import specifiers, since Node runs
      the actions', `changesets-changelog`'s, `git-hooks`' and
      `prettier-config`'s source unbuilt, and the root's `.ts` configs load from
      source too.
- `docs/decisions/` and `docs/references/` — the repo's own OKF bundles (see
  [Design decisions](#-design-decisions)).
- `.changeset/` — pending changesets (see
  [Versioning & releases](#-versioning--releases)).
- `.github/`:
  - `workflows/` — `ci.yml`, `release.yml` and `actions.lock`, the workflow
    lockfile `gh actions-lock` writes;
  - `rulesets/main.json` — protects `main`;
  - `scripts/check-action-pins.sh` — checks each third-party pin's SHA against
    its tag, run by `ci.yml`'s `🧹 Lint & format`.
- `renovate/actions.json` — the Renovate preset that updates consumers' action
  pins, extended as `github>jjloneman/jj-kit//renovate/actions`, and
  `actions-lockfile.json`, the opt-in one that then reruns `gh actions-lock`.
  - Renovate reads them from `main`, unversioned, so a change reaches every
    consumer at once; its PR takes an empty changeset.
- `.githooks/` — the `pre-commit` and `pre-push` hooks, each ending in one
  `exec node` line that runs `jj-kit-git-hooks`' command from
  `packages/git-hooks/src/`, found beside the hook, or at the repo root for a
  copy of the hook elsewhere.
- Root configs:
  - `eslint.config.ts`, a `createConfig` call on `jj-kit-eslint-config`, which
    also stamps a hash of `jj-kit-eslint-plugin`'s `src/` on its version, so a
    rule edit invalidates `.eslintcache`;
  - `prettier.config.ts`, which spreads `jj-kit-prettier-config`'s base from its
    `src/` by relative path, so formatting needs no build, and adds jj-kit's own
    Markdown wrap;
  - `tsconfig.json`, which covers the root's own files only;
  - `vitest.config.ts`, one Vitest project per package and action.
- `pnpm-workspace.yaml` — the workspace, the shared `catalog` of dependency
  versions, dev and runtime alike (referenced as `catalog:`), and the
  [moratorium](#-7-day-dependency-moratorium).

## 🎨 Code style

- **`jj-kit-eslint-config` enforces most of this section**, and `pnpm lint:fix`
  fixes what it can; its
  [README](packages/eslint-config/README.md#-what-it-turns-on) lists what's on.
- **Strict TypeScript:**
  - no `any`;
  - exported functions declare their return type (`isolatedDeclarations`
    enforces it);
  - `type` over `interface`;
  - a module is imported once, its types marked inline, as
    `import { type A, b }`, and an import of types alone is `import type`.
- **A `catch` binding is `unknown`**: narrow it with `instanceof` and `typeof`,
  never cast it.
- **Function parameters**: one positional parameter is fine; with two or more,
  take a single object with sorted keys.
- **Named functions are `function` declarations**; arrows are for callbacks and
  closures.
- **Braces always**, even around a one-line `if` body.
- **A multi-line expression statement gets a blank line above and below it**,
  such as a `vi.mock(…)` or an `expect(…)` that wraps, as ESLint's
  `padding-line-between-statements` does for `multiline-expression`.
  - Declarations and imports stay grouped.
- **An unused name keeps a `_` prefix** rather than being dropped, such as
  `const [_file, args] = call`, so it still says what it is.
- **Semantic names:**
  - module constants are `SCREAMING_SNAKE_CASE`;
  - boolean names read as questions, opening with an auxiliary verb (`is`,
    `has`, `should`, `can`, …).
- **Lexicographic ordering** of everything perfectionist's
  `recommended-alphabetical` preset sorts.
- **80 columns** for code, comments and Markdown.
- **A regex that would run past 80 columns is built from named pieces**:
  doc-commented `String.raw` constants, joined in a `new RegExp(…)`, as
  `no-dotted-jsdoc-param.ts`'s `DOTTED_PARAM` is, since Prettier never wraps a
  regex or a string.
  - `jj-kit/max-regex-length`, from `jj-kit-eslint-plugin`, enforces it, and
    `pnpm lint:fix` splits a long alternation into one `String.raw` piece per
    line; naming the pieces is yours.
- **Every README has a `## 📖 Table of contents`** right after its intro,
  linking each `##` and `###` heading.
  - A heading with an emoji keeps GitHub's anchor exactly, such as `#-install`
    for `## 📦 Install`; `⚙️` carries an invisible U+FE0F into its anchor.
- **Markdown is bullets and sub-bullets**, not prose paragraphs.
  - Prettier wraps them at 80 (`proseWrap: "always"`), frontmatter included, so
    write each bullet as one line and let `pnpm format` wrap it.
  - Tables, URLs and inline code in the body can't wrap, so leave those lines
    long rather than splitting them by hand; in frontmatter, Prettier may split
    inline code across lines.
  - Changesets (`.changeset/*.md`, but not its `README.md`) aren't wrapped, so
    each summary reaches `CHANGELOG.md` as one line.
  - See [How Markdown is wrapped](docs/decisions/markdown-wrap.md).
- **An issue or PR number in a Markdown file is a reference-style link**, such
  as `[#10]`, defined once at the bottom of the file as
  `[#10]: https://github.com/jjloneman/jj-kit/issues/10`, or `/pull/<n>` for a
  PR, since GitHub links a bare `#10` only in issues, PRs and commits.
  - Leave numbers in frontmatter, code blocks and inline code as they are.
  - Another repo's number links to that repo, as `[safe-fns#190]`.
- **Comments say only _why_.**
  - A comment of three lines or more is a `/* … */` block with a `*` on each
    line, never stacked `//` lines, and opens with one prose sentence, then `-`
    bullets.
    - `jj-kit/long-comment-block`, from `jj-kit-eslint-plugin`, enforces the
      block, and `pnpm lint:fix` converts stacked lines; the sentence and
      bullets are yours.
  - Once any bullet wraps, blank lines separate them all.
  - Put a blank line before a comment unless it's the first thing in its block.
  - A comment between two imports takes the same blank line above it and none
    below, even above a group's first import; an `eslint-disable-next-line`
    directive may go without.
- **American English** in all prose.

### TSDoc conventions

- **A doc comment on every function**, exported or not, with an `@returns` when
  it returns a value.
- **Every property of a named type gets its own doc comment.**
  - A doc comment that fits on one line within 80 columns, `@example` included,
    is written on one line.
- **A positional parameter gets an `@param` tag**, such as one an outside caller
  forces.
  - It's written `@param name - text`, such as
    `@param file - the path to read.`, and so is a `@typeParam`.
  - `tsdoc/syntax` fails one without the hyphen.
- **Document a destructured object parameter on its type literal's properties**,
  never with a dotted `@param options.key`.
  - An editor shows a property's comment at the call site, but nothing for a
    dotted `@param`.
  - `jj-kit/no-dotted-jsdoc-param`, from `jj-kit-eslint-plugin`, enforces it.

  ```ts
  /**
   * Greets someone by name, once or more.
   *
   * @returns the greeting, such as `hi Ada hi Ada`.
   */
  function greet({
    count,
    name,
  }: {
    /** How many times to repeat the greeting. */
    count: number;

    /** Who to greet. */
    name: string;
  }): string {
    return Array.from({ length: count }, () => `hi ${name}`).join(" ");
  }
  ```

- **A literal `{`, `}`, `<`, `>` or `@` in a doc comment, such as a scoped
  package name's, goes inside a code span or a fenced block**, anywhere in the
  comment, an `@example` included.
  - `tsdoc/syntax` reads a bare `{`, `<` or `@` as the start of an inline tag,
    an HTML tag or a block tag, and asks for a bare `}` or `>` to be escaped.
  - A backslash escape, such as `\{`, passes too, but a code span reads better.
  - An inline tag such as `{@link greet}` keeps its own braces.

### Key order

- **JSON and YAML keys are alphabetized at every level.**
  - ESLint's `jsonc/sort-keys` and `yml/sort-keys` enforce it, and
    `pnpm lint:fix` sorts them.
- **`package.json` opens with `name`, `version` and `description`**, then the
  rest alphabetized.
  - `exports`, `imports` and `typesVersions` keep their order at any depth,
    since the first match wins.
- **In a YAML list, a blank line separates an item that's an object with more
  than one key from its neighbors**, such as a workflow step with `with:`.
  - Single-key items, such as `- uses: …`, may sit together.
  - `jj-kit/multi-key-item-spacing` enforces it in every YAML file, and
    `pnpm lint:fix` adds the blank line, except right after a `|+` block scalar,
    whose value it would change.
- **GitHub YAML stays alphabetized too, except a few pinned keys**, in
  `.github/**/*.{yml,yaml}`, `action.{yml,yaml}` and
  `actions/*/action.{yml,yaml}`: identity and the conditions on whether it runs
  first, the long block last, so nothing hides beneath it.
  - A workflow: `name`, `run-name`, `on`, then the rest, then `jobs`.
  - A job: `name`, `needs`, `if`, then the rest, then `steps`.
  - A step: `name`, `id`, `if`, then the rest, then `run`.
  - An action: `name`, `description`, then the rest, then `runs`; in `runs`,
    `using` first and `steps` last.
  - An issue form: `name`, `description`, then the rest, then `body`.
  - A repo changes one mapping's pins with `githubYamlKeys`; the others keep the
    kit's.
  - The pins live in `jj-kit-eslint-config`'s `src/github-yaml.ts`,
    `pnpm lint:fix` applies them, and
    [How GitHub YAML keys are ordered](docs/decisions/github-yaml-order.md)
    gives each key's reason.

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
  `chore/gh-12-changesets-release-okf-agent-docs`:
  - the prefix is `feature/`, `bugfix/`, `release/`, or `chore/` for everything
    else;
  - `<n>` is the issue, and the slug is kebab-case.
- **PRs are squash-merged**, so the PR title becomes the commit on `main`.
  - It matches the issue's title.
- **`main` is protected** by
  [.github/rulesets/main.json](.github/rulesets/main.json):
  - changes land through a squash-merged PR;
  - unresolved review threads block the merge;
  - every CI job must pass;
  - there are no force pushes or deletion.
- **After editing the ruleset, reapply it** with
  `gh api --method PUT repos/jjloneman/jj-kit/rulesets/28043220 --input .github/rulesets/main.json`.
  - A `PUT` replaces the whole ruleset, so the file keeps every field.
  - A required check's change waits for the time [CI](#-ci) gives.

## 🏷️ Labels and the AI banner

- **Issues and PRs are assigned to `jjloneman`** and labeled by kind, spelling
  the emoji-prefixed labels exactly:
  - `✨ feature`, `🐞 bug`, `📝 documentation`, `📦 dependencies`, `🔧 tooling`,
    `🤖 ci`;
  - `🚀 release` is the version PR's, added by `release.yml`;
  - `🗺️ tracking` is for the roadmap and other tracking issues.
- **Bugs use 🐞**, in labels and headings; a `fix` commit keeps 🔧.
- **AI-written text on GitHub opens with a disclaimer banner**:
  `> **🤖 Disclaimer**: This description was generated with AI. (**Model**: _<model name and version>_)`.
  - A comment says "comment" in place of "description".

## 🧪 Testing

- **`pnpm test` runs every package's tests** as one Vitest workspace from the
  root.
  - It needs mikefarah's `yq` v4 and bash 4 or later on `PATH`, as GitHub's
    Ubuntu runners have, for the test that runs `check-action-pins.sh`.
  - Each package and action with a `package.json` is its own Vitest project.
  - **A project is named after its package's `name`, not its folder.**
    - Run one with `pnpm test --project @jjloneman/jj-kit-prettier-config`;
      `--project prettier-config` matches none.
    - Each folder under `actions/` is named after itself, except `actions/lib`,
      which is `actions-lib`.
- **`pnpm test:coverage` adds the gate:** **100%** statements, branches,
  functions, and lines across `actions/*/src` and `packages/*/src`.
- A branch nothing can reach is dead code to delete, not a line to exempt; no
  coverage-ignore comments.
- **Test data is fabricated.** Never copy a real repo's files into a test.
- **`vi.mock` takes `import("<module>")`, not the module's path as a string**,
  so the factory's return is typed against the real module.
- **Shape:** `describe("<unit>")` → `test("<scenario>")`.
  - `// Given` / `// When` / `// Then` comments, each followed by a hyphen and
    what that phase holds.
    - Each is its own comment, so three stacked phases stay `//` lines; a phase
      whose comment runs to three lines is a block, like any other.
  - Table tests name rows with `$description`.
  - An ESLint rule's tests are a `RuleTester` table instead, whose rows ESLint
    names with `name` and whose `valid` and `invalid` cases carry no
    Given/When/Then.

## ✅ Pre-commit checks

- **Run `pnpm check` before committing**, every gate CI requires except
  `🦋 Changeset`, `🚀 Release install` and `🔒 Actions lockfile`:
  - it fixes lint and formatting;
  - then runs the typecheck, the tests with coverage, the package checks and
    `pnpm okf:check`.
  - It rewrites files, so read the diff after.
- **`pnpm install` points `core.hooksPath` at `.githooks/`**, whose hooks run
  `jj-kit-git-hooks`' commands from source:
  - `pre-commit` runs ESLint `--fix` and Prettier `--write` on the staged files
    and stages the fixes; a partially staged file is checked and fixed from its
    staged copy, and its unstaged changes stay out of the commit;
  - `pre-push` typechecks the working tree, and warns when tracked files have
    uncommitted changes.
- Don't bypass the hooks (`--no-verify`) without the owner's approval.
- **ESLint's typed lint needs every `.ts` file inside a project**, through the
  nearest `tsconfig.json`.
  - A new top-level folder of `.ts` files goes in the root `tsconfig.json`'s
    `include`, unless each package in it has its own `tsconfig.json`, as in
    `packages/` and `actions/`.

## 🤖 CI

- **`ci.yml` runs on every PR and push to `main`**, on Node 26:
  - `🧹 Lint & format`;
  - `🔷 Typecheck`;
  - `🧪 Tests`, with coverage;
  - `📦 Package`, `pnpm lint:package` in each package that defines it;
  - `🚀 Release install`, which installs only the root's `dependencies`, as the
    release job does, and runs `changeset version` on a fabricated changeset;
  - `🔒 Actions lockfile`, GitHub's own verify action, which fails when
    `.github/workflows/actions.lock` misses an action the workflows use, or a
    locked pin no longer verifies upstream;
  - `📚 OKF records`, `pnpm okf:check` over a full-history checkout, since
    `okf check` diffs each record against `origin/main`.
- **On a PR it also runs `🦋 Changeset`**, through the kit's own
  [require-changeset](actions/require-changeset/action.yml) action, which fails
  when the PR adds or edits no changeset, judged by `changeset status`'s own
  reader (see [Versioning & releases](#-versioning--releases)).
  - It skips the version PR (`changeset-release/main`) from this repo, opened by
    `github-actions[bot]`; a fork's or a person's branch of that name is still
    checked.
  - **A Renovate PR (`renovate/**` from this repo, opened by `renovate[bot]`)
    needs a changeset only when it ships a change:**
    - a change to a versioned package's `dependencies`, `optionalDependencies`,
      `peerDependencies`, `engines` or entry points, a `catalog:` entry they
      point to included, or to a file it publishes, one `pnpm pack --dry-run`
      lists, such as an action's `action.yml`, needs a changeset that bumps each
      such package; the owner adds `pnpm changeset` to the Renovate branch;
    - any other file in a versioned package, such as a build config or a file
      the PR deletes, needs a changeset, an empty one included;
    - versioned means Changesets would release it: a name and version, not in
      `ignore`, and public, or private while `privatePackages.version` is on, as
      it is here, so the actions count;
    - a dev dependency, or the monorepo root's bump, ships nothing, so it passes
      without one.
    - It reads `pnpm-workspace.yaml` through `yq` v4, which GitHub's Ubuntu
      runners ship.
- `release.yml` runs on every push to `main`, and by hand from "Run workflow"
  (see below), in two jobs:
  - `📦 Plan and pack`, with `contents: read` alone, runs the kit's own
    [pack-release](actions/pack-release/action.yml) action, which decides,
    builds and packs;
  - `🦋 Version PR or publish`, holding the write permissions, runs
    [version-or-release](actions/version-or-release/action.yml) only while
    there's something to do, with no build.
- **jj-kit's workflows use its actions by `$/actions/<name>`**, which the runner
  reads from the running commit with no checkout, so a PR's CI runs the actions
  as that PR changes them.
- **Every third-party action in a workflow is pinned by the workflow lockfile**,
  `.github/workflows/actions.lock`, and its `uses:` is an exact tag, as
  `uses: <action>@vX.Y.Z`.
  - `gh actions-lock` (`gh extension install github/gh-actions-lock`) writes it;
    never edit it by hand.
  - It also pins the actions those actions use, through their own SHA pins.
  - **Rerun `gh actions-lock` after any pin change**, in a workflow or an
    `action.yml`, and commit the lockfile with it; `🔒 Actions lockfile` fails
    until you do.
  - A reusable workflow keeps a SHA pin, since a lockfile doesn't pin it.
- **Every third-party action in `actions/*/action.yml` is pinned by full commit
  SHA, with its exact `vX.Y.Z` tag in a comment**, as
  `uses: <action>@<sha> # vX.Y.Z`, since a consumer with no lockfile runs
  whatever it names.
  - Take the SHA the tag points to, peeled for an annotated tag:
    `gh api repos/<owner>/<repo>/commits/<tag> -q .sha`.
  - Sub-actions of one repo, such as `changesets/action/pack` and
    `changesets/action/publish`, share one SHA and move together.
  - A pin bump in an `action.yml` changes what that action ships, so it needs a
    changeset releasing it.
  - A pin bump also updates each comment or doc that describes the current pin:
    grep the repo for the old tag, such as `v2.1.2`.
    - Leave dated statements and record sources alone, since they name the
      version they were checked against; re-check a record's claim before moving
      it to the new version.
  - **Two checks enforce it:**
    - `jj-kit/pinned-uses` fails a `uses:` that's neither a local path, a
      digest-pinned image nor a full SHA with its `# vX.Y.Z`, or a kit action's
      own `# <name>@<x.y.z>`, on the same line; jj-kit's root `eslint.config.ts`
      turns on its `lockfile` option for the workflows, where an exact tag
      passes too;
    - `.github/scripts/check-action-pins.sh`, in `🧹 Lint & format`, fails a SHA
      that isn't the commit its tag names, which needs the network; it reads
      each `uses:` through `yq` v4, which GitHub's Ubuntu runners ship, skips a
      workflow's exact tag while the lockfile is tracked, and fails a
      third-party pin it can't read.
  - **`pinned-uses.agreement.test.ts`, in `jj-kit-eslint-plugin`, runs both
    checks over one set of `uses:` forms**, offline, through a fake `gh`.
    - Each fixture names what both say, or where they're meant to differ and
      why, so a change to how either reads `uses:` adds its fixture there.
  - See
    [How the actions' own dependencies are pinned](docs/decisions/action-pins.md).
- **Every job's and every named step's `name` opens with an emoji**, and each
  step of the kit's own actions is named.
  - `jj-kit/emoji-job-step-names` enforces the emoji, a fully-qualified one, so
    a symbol such as `☁` needs U+FE0F after it, as `☁️`; nothing enforces the
    naming.
- **Every job declares its own `permissions`**, under a top-level
  `permissions: {}`.
- **Every `ci.yml` job is a required check** in
  [.github/rulesets/main.json](.github/rulesets/main.json), by its display name.
  - Renaming one, or adding one, means updating `required_status_checks` there
    and reapplying the ruleset.
  - **Never require `release.yml`'s jobs:** they run only on `main`, so they
    never report on a PR, and every PR would wait on them forever.
  - **Reapply from `main` right after the PR that adds a job merges**, once the
    job has reported there under its exact name.
    - Any sooner, every other PR waits on a check that never runs on it.
    - A PR opened before then needs `main` merged in before it can merge.
  - **A PR that renames or removes a job reapplies from its branch right before
    it merges**, since its old name never reports on it.

## 🕒 7-day dependency moratorium

- **No npm dependency may enter the lockfile until it has been published for at
  least 7 days**, enforced by `minimumReleaseAge: 10080` in
  [pnpm-workspace.yaml](pnpm-workspace.yaml).
- **Pick the newest version that is at least 7 days old**, checked with
  `npm view <package> time`.
  - If the lockfile fails the check, downgrade the entry rather than relaxing
    the floor.
- **The owner's own `@jjloneman/*` packages skip it**, through
  `minimumReleaseAgeExclude`, so a kit release is usable the day it ships.
  - Their own dependencies still go through the floor.
- The floor doesn't apply to git dependencies, which have no publish date, so
  don't add one.
- **Versions are pinned exactly** (`saveExact: true`).
  - A dependency more than one package uses, as a dev or a runtime dependency,
    goes in the `catalog`; the root and each action count as packages.
    - A workspace package, such as `jj-kit-tsconfig`, stays `workspace:*`.
    - `pnpm pack` writes the catalog's exact version into the published
      `package.json`, so a runtime one still reaches consumers pinned.
    - A peer range stays written by hand, since a catalog entry is one exact
      version; when a catalog bump moves past a peer range, such as
      `jj-kit-eslint-plugin`'s on `eslint-plugin-perfectionist`, raise the range
      in the same PR.
  - **Exact pinning has one exception: a published package's runtime dependency
    that another of its dependencies or peers also requires as a dependency, not
    a peer**, such as `jj-kit-prettier-config`'s `sh-syntax`, or
    `jj-kit-eslint-plugin`'s `@eslint-community/regexpp`, which its peer ESLint
    depends on: it takes that package's own range, so a consumer installs one
    copy (see
    [What the shared Prettier config holds](docs/decisions/prettier-config.md)
    and [How the ESLint plugin is shaped](docs/decisions/eslint-plugin.md)).
- **TypeScript stays on 6.0.x** while `typescript-eslint` peers on
  `typescript <6.1.0`.
- **`typescript-eslint` moves together with `@typescript-eslint/utils`** in the
  catalog.

## 🚀 Versioning & releases

- **Releases use [changesets](https://github.com/changesets/changesets).**
- **Each package is versioned on its own**, with no `fixed` or `linked` groups,
  and follows SemVer.
- **Every PR adds or edits a changeset**, and CI fails one that doesn't.
  - The version PR, and a Renovate PR that ships nothing, are exempt (see
    [CI](#-ci)).
  - A PR that changes what a package ships runs `pnpm changeset`, naming each
    package it bumps, the bump, and the summary for that package's
    `CHANGELOG.md`.
  - A PR that only touches tooling, tests, CI, or docs runs
    `pnpm changeset --empty`, which records no release.
  - **Name every package you want released.** A package that depends on another
    kit package is bumped on its own only when the new version falls outside the
    range it depends on.
    - `updateInternalDependencies: patch` only updates that range in a dependent
      that's already being released.
- **Changelog lines come from `@jjloneman/jj-kit-changesets-changelog`**, loaded
  from `packages/changesets-changelog/src/index.ts` under Node's type stripping,
  so versioning needs no build first.
  - Each line takes the gitmoji and scope of the PR title that added the
    changeset, so a PR title that breaks the commit conventions loses them.
  - The source must stay erasable syntax with `.ts` import specifiers.
  - At runtime it imports only Node built-ins, since the release job installs
    nothing else for it (see below).
  - See [How changelog lines are built](docs/decisions/changelog-format.md).
- **The release job installs only the root's `dependencies`**, through `setup`'s
  `install: root`, so:
  - `@changesets/cli` stays in the root's `dependencies`, not `devDependencies`;
  - anything `.changeset/config.json` loads goes there too, with what it imports
    at runtime and its peers;
  - `.changeset/config.json` keeps `"format": false`, since no formatter is
    installed there.
  - **`ci.yml`'s `🚀 Release install` runs that install and the version path**
    on every PR and push to `main`, so a miss fails there first; the publish
    path isn't run in CI.
  - See
    [Why the release builds without write access](docs/decisions/unprivileged-release-build.md).
- **Empty changesets never release.**
  - `release.yml` opens no version PR while every pending changeset is empty.
  - Instead, `pack-release` publishes past them whenever
    `changeset publish-plan` lists a version npm or the git tags lack; with
    nothing listed, it builds nothing and ends green.
  - The next real one's version PR deletes them all.
- **`release.yml` keeps a rolling `chore(release): 🚀 version packages` PR
  open** while changesets are pending, labeled `🚀 release` and assigned to
  `jjloneman`.
  - Its CI run is started by `github-actions[bot]`, so it waits for approval.
  - Approve it on the PR before merging, since `main` requires every check.
  - Squash-merging it bumps each package's `package.json` and writes its
    `CHANGELOG.md`.
  - **Its squash commit keeps the PR title as its subject**, with one
    `- release <name>@<version>` bullet per package or action it releases, the
    exact spec npm installs and the tag the release run makes, then `Refs:` for
    each issue whose changesets it ships.
    - The only trailer is GitHub's `Co-authored-by: github-actions[bot]`, since
      the bot wrote the PR's changes; no Claude trailer.
    - The example is [#20]'s own commit, from before [#45] renamed the packages,
      so its bullet has the old `kit-` prefix.

    ```text
    chore(release): 🚀 version packages (#20)

    - release @jjloneman/kit-changesets-changelog@0.1.0

    Refs: #4
    Co-authored-by: github-actions[bot] <41898282+github-actions[bot]@users.noreply.github.com>
    ```

  - The run on that merge builds with `pnpm build` and packs in the plan job,
    then publishes the packed tarballs from the release job.
  - That publishes every package version npm doesn't have yet, and tags each as
    `<name>@<version>`, such as `@jjloneman/jj-kit-tsconfig@1.0.0`.
  - Each action is tagged the same way, such as `require-changeset@1.0.0`, with
    nothing published.
- **If a version PR's merge published nothing, a newer push cancelled its run**,
  since the concurrency group doesn't queue.
  - The next push to `main` with no releasing changeset pending publishes it; to
    publish sooner, start `release.yml` on `main` from Actions → "Run workflow".
  - **Never use "Re-run jobs" on an old run:** it acts on that run's commit, so
    it could publish from a stale commit or rebuild the version PR without later
    changes.
- **A red `🦋 Version PR or publish` job on a docs or CI merge means a version
  is waiting to publish** and its publish failed, usually a new package's first
  version whose trusted publisher isn't set up yet.
  - Each push to `main` with only empty changesets retries it, so it stays red
    until fixed; fix the publish rather than the run (see
    [Why empty changesets don't block a publish](docs/decisions/publish-past-empty-changesets.md)).
- **Publishing uses npm trusted publishing** (OIDC, `id-token: write`), so no
  npm token exists.
  - Provenance is signed by the same identity.
- **A package's first version is published by hand**, with `--provenance=false`,
  before the first version PR that bumps it merges.
  - Trusted publishing can only be set up for a package that already exists, so
    the automated publish of a package npm has never seen fails partway.
  - **Publish it as a `0.0.1-stage` placeholder with `--tag stage`**, set with
    `npm pkg set version=0.0.1-stage` and reverted after, never committed.
    - As of 2026-11-26 npm reserves `0.0.0-stage` for its staged publishing and
      refuses it with a 403.
    - **Build it if it has a build, `pnpm pack` it, revert the version, then
      publish the tarball** with
      `npm publish <tarball> --tag stage --provenance=false --access public`.
      - Only `pnpm pack` swaps in `publishConfig`'s `exports` and `types` and
        resolves `workspace:*` and `catalog:`; `npm publish` from the package
        folder would ship a package's `src/` exports, such as `eslint-config`'s,
        and those specifiers as they are (see
        [What the shared ESLint config holds](docs/decisions/eslint-config.md)).
    - The placeholder is staged for about four minutes, as of 2026-12-10, before
      `npm view` sees it.
      - Meanwhile the package page shows npm's own `0.0.0-stage`, and its
        settings already work, so the trusted publisher can be added at once.
  - The owner then adds `release.yml` as its trusted publisher, with "Allow npm
    publish" ticked, in an external browser: the Claude desktop app's browser
    pane can't answer npm's security-key 2FA.
    - It stays "Pending validation" until a publish goes through it, with a
      deadline about two days out, so merge the version PR before then.
- **Never hand-run a version bump or `git tag`**; the version PR owns both.
- `CHANGELOG.md` is in `.prettierignore`, since changesets writes it.

## 📚 Design decisions

- **Why the kit works the way it does is recorded in two
  [Open Knowledge Format](https://github.com/GoogleCloudPlatform/knowledge-catalog/blob/main/okf/SPEC.md)
  v0.2 bundles:**
  - [docs/decisions/](docs/decisions/index.md) — one Markdown file per decision;
  - [docs/references/](docs/references/index.md) — reference material, such as
    the architecture.
- **Each bundle lists its records in its `index.md`.**
- **A record's `tags` are a YAML block list**, one `- tag` per line, sorted
  alphabetically, naming every specific subject it covers.
  - Each comes from its bundle's tag vocabulary in `index.md`; add a new tag
    there first.
- **They're signed off with [okf-tools](https://github.com/jjloneman/okf-tools)'
  `okf-verify`**, configured by `okf.bundles` and `okf.verifiedBy` in
  `package.json`.
- **`pnpm okf:check` runs okf-tools' `okf check --strict`** over both bundles,
  with the house rules `okf.rules` turns on, such as `issue-links`, and fails on
  a warning too.
  - So every footnote in a record needs a `sources` entry with its id, and a
    `generated.at` ahead of the clock fails.
- **Base a record on the code and the closed threads**, not on memory.
  - Re-read the code before stating a setting or a fallback.
  - Date-stamp facts that can drift ("as of 2026-11-25").
- **An agent writes a record as `status: draft`** and records itself in
  `generated`, as `<producer>/<version>` (`claude-code/<model-id>`).
  - It never adds a `verified` entry on its own.
- **Never make up a date or time** in a record: `generated.at`, an "as of" date,
  anything.
  - Read it right before writing it: `date -u +%Y-%m-%dT%H:%M:%SZ` for a
    timestamp, `date -u +%Y-%m-%d` for an "as of" date.
  - A `generated.at` ahead of the clock doesn't take a sign-off: okf-tools reads
    a record as changed while `generated.at` is later than `verified.at`.
- **An agent verifies only when the owner asks**, with
  `pnpm okf:verify --yes <paths>`.
  - Name the files rather than passing `--changed`, unless the owner asked for
    every changed record.
  - **It commits the stamp itself**, such as
    `docs(decisions): 📝 verify 1 decision record`, and never pushes; push it
    after.
    - Pass `--no-commit` to leave the edit uncommitted instead.
- **Check a record's `verified` before changing the behavior it describes:**
  - any `verified` entry means someone signed it off (usually `human:jjloneman`,
    the owner), so change the behavior only with the owner's agreement;
  - no `verified` means it is an unreviewed draft.
- **Either way, update the record in the same PR as the change.**
  - Re-stamp `generated` (`by` and `at`, the time read from `date -u`), so a
    signed-off record shows as changed until it is verified again.

## 🛑 Deleting things

- **Confirm with the owner before deleting anything the current task didn't
  create:**
  - files;
  - branches;
  - issues;
  - remote state.

[#1]: https://github.com/jjloneman/jj-kit/issues/1
[#20]: https://github.com/jjloneman/jj-kit/pull/20
[#45]: https://github.com/jjloneman/jj-kit/issues/45
