---
type: Decision
title: "How GitHub YAML keys are ordered"
description:
  "`jj-kit-eslint-config` keeps GitHub's YAML alphabetized, like every other
  file, except a few keys pinned for a stated reason: identity and the
  conditions on whether a thing runs first, and its long block last, so nothing
  hides beneath it."
tags:
  - actions
  - eslint
  - github-actions
  - jj-kit-eslint-config
  - yaml
sources:
  - id: github-issue-forms
    resource: https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/syntax-for-issue-forms
    title: GitHub docs, Syntax for issue forms
  - id: github-metadata-syntax
    resource: https://docs.github.com/en/actions/reference/workflows-and-actions/metadata-syntax
    title: GitHub docs, Metadata syntax reference
  - id: github-workflow-syntax
    resource: https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax
    title: GitHub docs, Workflow syntax for GitHub Actions
  - id: yaml-spec
    resource: https://yaml.org/spec/1.2.2/
    title: YAML Ain't Markup Language version 1.2.2
status: stable
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-10T23:34:17Z" }
verified: { by: "human:jjloneman", at: "2026-12-11T00:00:54Z" }
---

# How GitHub YAML keys are ordered

- `jj-kit-eslint-config` sorts the keys of GitHub's YAML, in
  `.github/**/*.{yml,yaml}`, a root `action.{yml,yaml}` and
  `actions/*/action.{yml,yaml}`, through `yml/sort-keys`.
- The order it first carried came from okf-tools, unrecorded, and wasn't
  GitHub's own; [#52] asked for the reason behind each key's place.

## Decision

- **As of 2026-11-29, every mapping is alphabetized, case-insensitive, except
  the keys below**, each pinned for one of three reasons:
  1. **identity**: what almost every reader wants first, as `name`, `version`
     and `description` lead a `package.json`;
  2. **a condition**: it decides whether the thing runs, so it's read before the
     thing;
  3. **the long block**: it goes last, so no short key hides beneath it.
- **A key without one of those reasons sorts alphabetically**, however important
  it seems.
- **Key order changes no behavior.** A YAML mapping is "an unordered set of
  key/value node pairs", whose key order "should not be referenced during
  construction"[^yaml-spec]; GitHub's syntax docs make order matter only inside
  a list, such as `branches` patterns[^github-workflow-syntax], and never
  recommend a key order.
  - Order inside a list, such as `steps`, does matter, and no sort touches it.

### A workflow's top level: `name`, `run-name`, `on`, …, `jobs`

| Key                                                           | Place        | Why                                                                   |
| ------------------------------------------------------------- | ------------ | --------------------------------------------------------------------- |
| `name`                                                        | first        | Identity: the workflow's label in the Actions list and on every check |
| `run-name`                                                    | second       | Identity: each run's title in that list, so it pairs with `name`      |
| `on`                                                          | third        | Condition: when the workflow runs at all                              |
| `cache-mode`, `concurrency`, `defaults`, `env`, `permissions` | alphabetical | Settings for the jobs, of equal weight, all still above `jobs`        |
| `jobs`                                                        | last         | Long block: it can run hundreds of lines                              |

- `permissions` isn't pinned beside `on`: with `jobs` last it already sits in
  the short header, above every job.

### A job: `name`, `needs`, `if`, …, `steps`

| Key                                                                       | Place        | Why                                                                                          |
| ------------------------------------------------------------------------- | ------------ | -------------------------------------------------------------------------------------------- |
| `name`                                                                    | first        | Identity: the job's label in the checks list                                                 |
| `needs`                                                                   | second       | Condition: the job waits on those jobs and is skipped when they fail; `if` often reads them  |
| `if`                                                                      | third        | Condition: whether the job runs                                                              |
| `concurrency`, `container`, `continue-on-error`, `defaults`, `env`        | alphabetical | Settings, of equal weight                                                                    |
| `environment`, `outputs`, `permissions`, `runs-on`, `secrets`, `services` | alphabetical | Where it runs, what it may touch and what it returns, none needed before the others          |
| `strategy`, `timeout-minutes`, `uses`, `with`                             | alphabetical | A matrix read a few lines above is fine in a short header; `uses` already sorts above `with` |
| `steps`                                                                   | last         | Long block                                                                                   |

### A step: `name`, `id`, `if`, …, `run`

| Key                                                    | Place        | Why                                                                                                               |
| ------------------------------------------------------ | ------------ | ----------------------------------------------------------------------------------------------------------------- |
| `name`                                                 | first        | Identity: the step's label in the log, so the steps scan as a list of labels                                      |
| `id`                                                   | second       | Identity: the handle later steps read it by, as `steps.<id>.outputs`; rare, so a step with one is one others need |
| `if`                                                   | third        | Condition: whether the step runs                                                                                  |
| `continue-on-error`, `env`, `shell`, `timeout-minutes` | alphabetical | With `run` last they all sit above the script they shape                                                          |
| `uses`, `with`, `working-directory`                    | alphabetical | `uses` already sorts above `with`, and a step has `uses` or `run`, not both                                       |
| `run`                                                  | last         | Long block: a script can run 50 lines                                                                             |

- `id` was first left alphabetical, since nothing in its own step reads it; the
  owner pinned it on 2026-11-29: when an `if` reads `steps.decide.outputs`, the
  reader hunts for `id: decide`, and pinned it's always the second line.

### An action's `action.yml`: `name`, `description`, …, `runs`

| Key                                       | Place        | Why                                                                 |
| ----------------------------------------- | ------------ | ------------------------------------------------------------------- |
| `name`, `description`                     | first        | Identity: what the action is and does, as `package.json` leads with |
| `author`, `branding`, `inputs`, `outputs` | alphabetical | Already readable alphabetically, `inputs` beside `outputs`          |
| `runs`                                    | last         | Long block: the implementation                                      |
| `runs.using`                              | first        | It decides which other `runs` keys are valid                        |
| `runs.steps`                              | last         | Long block                                                          |

- A JavaScript action's `pre`, `main` and `post` would read in run order, but
  they sort alphabetically: the kit writes composite actions, and run order
  alone isn't one of the three reasons.

### An issue form: `name`, `description`, …, `body`

| Key                                                | Place        | Why                                                 |
| -------------------------------------------------- | ------------ | --------------------------------------------------- |
| `name`, `description`                              | first        | Identity: what the template chooser shows           |
| `assignees`, `labels`, `projects`, `title`, `type` | alphabetical | What the new issue is stamped with, of equal weight |
| `body`                                             | last         | Long block: the form's fields                       |

### A repo's own pins

- **`githubYamlKeys` changes one mapping's pins and keeps the rest**, such as
  `{ step: { first: ["name", "if"] } }`, which also keeps the step's default
  `last` (the owner chose on 2026-11-29, on [#52]).
  - `githubYamlOrder(overrides)`, `DEFAULT_GITHUB_YAML_KEYS` and
    `keyOrder({ first, last })` are exported for a repo that wires
    `yml/sort-keys` itself.
  - A repo's own `yml/sort-keys` options replace the kit's whole list: run on
    2026-11-29, overriding only the step's pins stopped reporting `jobs` above
    `name` at the top level.
  - **Rejected: exports alone**, with no option, which makes every repo that
    wants a change wire the rule by hand.

### Every other mapping

- **Plain alphabetical**, such as `with`, `env`, `inputs` and `on`'s events, a
  schedule's `cron` and `timezone` included, which alphabetical already orders.
- **The three top-level orders share one option**, since a workflow, an action
  and an issue form never share their pinned keys.

### Rejected

- **Rejected: plain alphabetical everywhere**, which moved 55 keys in jj-kit and
  put `on` and `permissions` below every job, a step's `name` mid-step, and a
  step's `run` above the `shell` that runs it.
- **Rejected: `name` first, then alphabetical**, which moved 34 keys and still
  put `on` below every job.
- **Rejected: GitHub's reference order**, the order its docs' sections run
  in[^github-workflow-syntax][^github-metadata-syntax][^github-issue-forms],
  which moved 43 keys and opened each step with `id`; the docs never call it a
  recommendation.
- **Rejected: okf-tools' order**, extended with the keys it didn't name, which
  moved nothing but named 13 top-level keys with no recorded reason.
- **Rejected: a full reading order for every key**, the one Fable designed from
  first principles when asked on 2026-11-29: most positions had a reason but not
  one of the three, such as `strategy` above `runs-on` because `runs-on` reads
  `matrix.*`.
- Measured on 2026-11-29 against jj-kit's own two workflows and four actions;
  the chosen order moved 10 keys, all in the workflows.

## Why

- Alphabetical is what every other JSON, YAML and TypeScript object in the kit
  uses, so a reader finds a key where they'd look for it.
- The three reasons are the cases where alphabetical buries what a reader needs
  first or hides a short key beneath a long one.

## Consequences

- A key GitHub adds later sorts alphabetically with no change to the config,
  unless it meets one of the three reasons.
- A heavily shuffled file can take more than one `pnpm lint:fix`, since ESLint
  applies at most 10 fix passes a run.

## Links

- [#10], the issue that built the config.
- [#52], whose review asked for each key's reason.
- [What the shared ESLint config holds](eslint-config.md).

[^yaml-spec]:
    Read on 2026-11-29: the spec calls a mapping's content "an unordered set of
    key/value node pairs", and says mapping key order "should not be referenced
    during construction".

[^github-workflow-syntax]:
    Read on 2026-11-29: "The order that you define patterns matters", under the
    branch filters; the sections run `name`, `run-name`, `on`, `permissions`,
    `env`, `defaults`, `concurrency`, `jobs`.

[^github-metadata-syntax]:
    Read on 2026-11-29: the sections run `name`, `author`, `description`,
    `inputs`, `outputs`, `runs`, `branding`.

[^github-issue-forms]:
    Read on 2026-11-29: the top-level keys table runs `name`, `description`,
    `body`, `assignees`, `labels`, `title`, `type`, `projects`.

[#10]: https://github.com/jjloneman/jj-kit/issues/10
[#52]: https://github.com/jjloneman/jj-kit/pull/52
