# jj-kit/emoji-job-step-names

- One of [`jj-kit-eslint-plugin`](../../README.md#-rules)'s rules.
- It reads YAML, so `recommended` leaves it out: turn it on beside
  eslint-plugin-yml, as the README's [Setup](../../README.md#-setup) shows.

- **Reports a job's or a named step's `name` that doesn't open with an emoji**,
  in a workflow's `jobs.<id>` and `jobs.<id>.steps`, and in a composite action's
  `runs.steps`.
  - An emoji in each name makes the jobs and steps easy to scan in the Actions
    UI and a PR's checks.
- **It reads Unicode's `RGI_Emoji` set**, whole sequences such as keycaps
  (`1️⃣`), flags (`🇳🇱`), ZWJ sequences (`👩‍💻`) and skin tones (`👍🏽`).
  - A symbol with a text default, such as `☁` or `⬆`, counts only with U+FE0F
    after it, as `☁️`, since without it many platforms draw it as plain text.
  - A bare digit, `#`, `©` or `™` doesn't count.
  - No space is needed after the emoji.
- **It leaves every other `name` alone**: an action's input under `with:`, a
  matrix entry's, an environment's, a service's, and a workflow's, an action's
  or an issue form's own.
  - An unnamed step, or one whose `name` is empty, blank or null, passes; a
    number, a boolean or a `${{ }}` expression is reported.
- **It reads through a YAML anchor or tag** on the name, its key, the job, the
  step or `steps`, and reports an alias, `name: *step`, since it can't follow
  one to its anchor.
  - It reads a key written as an alias, such as `*n :` after `x: &n name`, as
    the key its anchor marks, so a `name`, `jobs`, `steps` or `runs` written
    that way is checked too; an anchor in an earlier document counts.
  - A `name` a merge key, `<<: *defaults`, brings in is invisible to it.
- **Not fixable**: it can't pick the emoji.

- ❌ Fails:

```yaml
jobs:
  test:
    name: Tests
    runs-on: ubuntu-latest
    steps:
      - name: Run the tests
        run: pnpm test
```

- ✅ Passes:

```yaml
jobs:
  test:
    name: 🧪 Tests
    runs-on: ubuntu-latest
    steps:
      - name: 🧪 Run the tests
        run: pnpm test
```
