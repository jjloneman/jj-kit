import { ACTION_PINS } from "../tool-versions.ts";
import {
  type NewFile,
  type NewRepo,
  OWNER,
  OWNER_ID,
  releaseOf,
} from "./repo.ts";

/** The checkout every job opens with. */
const CHECKOUT = `actions/checkout@${ACTION_PINS["actions/checkout"].sha} # ${ACTION_PINS["actions/checkout"].tag}`;

/** The step that installs Node alone. */
const SETUP_NODE = `actions/setup-node@${ACTION_PINS["actions/setup-node"].sha} # ${ACTION_PINS["actions/setup-node"].tag}`;

/** The branch Changesets keeps the version PR on. */
const VERSION_BRANCH = "changeset-release/main";

/** A job of `ci.yml` that runs the repo's own scripts. */
type ScriptJob = {
  /** Its key. */
  id: string;

  /** Its display name, which the ruleset requires. */
  name: string;

  /** The commands it runs, in order. */
  runs: string[];
};

/** Every job name a pull request must pass. */
export const CHECK_NAMES = {
  changeset: "🦋 Changeset",
  format: "🧹 Format",
  lint: "🧹 Lint & format",
  ownerApproval: "🔏 Owner approval",
  package: "📦 Package",
  prTitle: "🏷️ PR title",
  test: "🧪 Tests",
  typecheck: "🔷 Typecheck",
} as const;

/**
 * Builds the GitHub workflows.
 *
 * @param repo - The new repo.
 * @returns The files.
 */
export function buildWorkflows(repo: NewRepo): NewFile[] {
  return [
    { name: "ci", text: buildCi(repo) },
    { name: "owner-approval", text: buildOwnerApproval(repo) },
    { name: "pr-title", text: buildPrTitle(repo) },
    { name: "release", text: buildRelease(repo) },
    ...(repo.answers.isPublic
      ? [{ name: "scorecard", text: buildScorecard(repo) }]
      : []),
  ].map(({ name, text }) => ({ path: `.github/workflows/${name}.yml`, text }));
}

/**
 * Lists the checks a pull request must pass, by their jobs' display names.
 *
 * @param repo - The new repo.
 * @returns The names.
 */
export function listChecks(repo: NewRepo): string[] {
  return [
    CHECK_NAMES.changeset,
    ...listScriptJobs(repo).map(({ name }) => name),
    CHECK_NAMES.ownerApproval,
    CHECK_NAMES.prTitle,
  ];
}

/**
 * Builds `ci.yml`, which runs on every pull request and push to `main`.
 *
 * @param repo - The new repo.
 * @returns The file's text.
 */
function buildCi(repo: NewRepo): string {
  const jobs = listScriptJobs(repo).map(
    ({ id, name, runs }) => `
  ${id}:
    name: ${name}
    permissions:
      contents: read
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: ${CHECKOUT}
        with:
          persist-credentials: false

      - uses: ${pinAction({ name: "setup", repo })}
${runs.map((run) => `      - run: ${run}\n`).join("")}`
  );

  const isPullRequest = "github.event_name == 'pull_request'";

  const isVersionPr =
    `github.head_ref == '${VERSION_BRANCH}' && ` +
    "github.event.pull_request.head.repo.full_name == github.repository";

  return `name: ☁️ CI

on:
  pull_request: {}
  push:
    branches: [main]

# A second push to a PR cancels the first push's run. A run on \`main\` records
# that commit, so it's never cancelled.
concurrency:
  cancel-in-progress: ${fill(isPullRequest)}
  group: ${fill("github.workflow")}-${fill("github.ref")}-${fill(`${isPullRequest} && 'pr' || github.sha`)}

# Nothing by default; each job grants only what it uses.
permissions: {}
${describeChecks(repo)}
jobs:
  changeset:
    name: ${CHECK_NAMES.changeset}
    # Every PR except the version PR, which only uses changesets up.
    #
    # - It's matched by branch and by repo, so a fork's branch of the same name
    #   is still checked.
    if: ${fill(`${isPullRequest} && !(${isVersionPr})`)}
    permissions:
      contents: read
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      # The full history, so the base branch exists to diff against.
      - uses: ${CHECKOUT}
        with:
          fetch-depth: 0
          persist-credentials: false

      - uses: ${pinAction({ name: "setup", repo })}

      # Fails when the PR adds no changeset; one that releases nothing adds
      # \`pnpm changeset --empty\`.
      - uses: ${pinAction({ name: "require-changeset", repo })}
${jobs.join("")}`;
}

/**
 * Builds `owner-approval.yml`, which holds the version PR for the owner.
 *
 * @param repo - The new repo.
 * @returns The file's text.
 */
function buildOwnerApproval(repo: NewRepo): string {
  const head = "github.event.pull_request.head";

  const isVersionPr =
    `${head}.repo.full_name == github.repository && ` +
    `${head}.ref == '${VERSION_BRANCH}'`;

  return `name: ${CHECK_NAMES.ownerApproval}

# A review reruns the check, so the version PR's verdict follows the owner's
# latest review.
on:
  pull_request: {}
  pull_request_review:
    types: [dismissed, submitted]

# Nothing by default; each job grants only what it uses.
permissions: {}

# No \`concurrency\` group: the job reads the reviews live, so any run's verdict
# is current, and a cancelled run could end up as the newest one, which is the
# only one a required check reads.
jobs:
  owner-approval:
    name: ${CHECK_NAMES.ownerApproval}
    # Fails the version PR until the owner approves its latest commit; every
    # other PR skips the job, which counts as passing.
    if: ${fill(isVersionPr)}
    permissions:
      pull-requests: read
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      # The action needs Node 26, and the runner's own is older.
      - uses: ${SETUP_NODE}
        with:
          node-version: "26"
          package-manager-cache: false

      # \`approver-id\` is who counts, since a login can be renamed and taken by
      # someone else.
      - uses: ${pinAction({ name: "owner-approval", repo })}
        with:
          approver-id: "${OWNER_ID}"
          approver-login: ${OWNER}
          version-branch: ${fill(`${head}.ref`)}
`;
}

/**
 * Builds `pr-title.yml`, which checks the title a squash merge commits.
 *
 * @param repo - The new repo.
 * @returns The file's text.
 */
function buildPrTitle(repo: NewRepo): string {
  return `name: ${CHECK_NAMES.prTitle}

# A workflow of its own, so editing a title reruns this check alone, never the
# whole CI.
on:
  pull_request:
    types: [edited, opened, reopened, synchronize]

# Nothing by default; each job grants only what it uses.
permissions: {}

# No \`if:\` and no \`concurrency\` group: a skipped job would count as passing a
# title that had failed, and a cancelled one could end up as the newest run,
# which is the only one a required check reads.
jobs:
  pr-title:
    name: ${CHECK_NAMES.prTitle}
    permissions:
      contents: read
      pull-requests: read
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      # The action reads the repo's scopes and types from this one file.
      - uses: ${CHECKOUT}
        with:
          persist-credentials: false
          sparse-checkout: package.json
          sparse-checkout-cone-mode: false

      - uses: ${SETUP_NODE}
        with:
          node-version: "26"
          package-manager-cache: false

      - uses: ${pinAction({ name: "pr-title", repo })}
`;
}

/**
 * Builds `release.yml`, which opens the version PR and releases its merge.
 *
 * - A package published to npm is built in the job that can't write, and the
 *   other one signs it in to npm; any other repo's release is a tag and a
 *   GitHub Release.
 *
 * - A private repo's changelog needs the whole history at once, since the
 *   action fetches more of it with no login.
 *
 * @param repo - The new repo.
 * @returns The file's text.
 */
function buildRelease(repo: NewRepo): string {
  const { isPublic, isPublished } = repo.answers;

  return `name: 🚀 Release

on:
  push:
    branches: [main]

# Queue rather than cancel: a cancelled run could be the one on the version
# PR's merge commit, which is the run that releases.
concurrency:
  cancel-in-progress: false
  group: ${fill("github.workflow")}

# Nothing by default; each job grants only what it uses.
permissions: {}

jobs:
  plan:
    name: 📦 Plan
    # Decides whether this run opens the version PR, releases or does nothing.
    outputs:
      next: ${fill("steps.pack.outputs.next")}
      pack-dir-artifact-id: ${fill("steps.pack.outputs.pack-dir-artifact-id")}
    permissions:
      contents: read
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      # The tags, so Changesets sees which versions are already tagged.
      - uses: ${CHECKOUT}
        with:
          fetch-tags: true
          persist-credentials: false

      # Uncached, so nothing another job saved reaches a release.
      - uses: ${pinAction({ name: "setup", repo })}
        with:
          cache: false

      - id: pack
        uses: ${pinAction({ name: "pack-release", repo })}
${isPublished ? "        with:\n          build-script: pnpm build\n" : ""}
  release:
    name: 🦋 Version PR or release
    needs: plan
    if: ${fill("needs.plan.outputs.next != 'none'")}
    permissions:
      contents: write
${isPublished ? "      id-token: write\n" : ""}      pull-requests: write
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
${isPublic ? "" : "      # The full history, which a private repo can't fetch more of later.\n"}      - uses: ${CHECKOUT}
        with:
${isPublic ? "" : "          fetch-depth: 0\n"}          persist-credentials: false

${
  isPublished
    ? "      # Uncached, since this job can push and publish.\n"
    : "      # Uncached and with `dependencies` alone, since this job can push: they\n" +
      "      # hold only what a release runs.\n"
}      - uses: ${pinAction({ name: "setup", repo })}
        with:
          cache: false
${isPublished ? "" : "          install: root\n"}
      # With pending changesets, opens or updates the version PR; once it's
      # merged, releases it.
      - uses: ${pinAction({ name: "version-or-release", repo })}
        with:
          assignee: ${OWNER}
          github-token: ${fill("secrets.GITHUB_TOKEN")}
          next: ${fill("needs.plan.outputs.next")}
          pack-dir-artifact-id: ${fill("needs.plan.outputs.pack-dir-artifact-id")}
`;
}

/**
 * Builds `scorecard.yml`, a caller of the kit's reusable workflow.
 *
 * @param repo - The new repo.
 * @returns The file's text.
 */
function buildScorecard({ kit }: NewRepo): string {
  const { sha, version } = releaseOf({ kit, name: "scorecard" });

  return `name: 🛡️ Scorecard

# OpenSSF Scorecard grades the repo's supply-chain practices and publishes the
# result for the README's badge.
#
# - It runs only on \`main\` and weekly, never on a PR, so it's never a required
#   check.
on:
  branch_protection_rule: {}
  push:
    branches: [main]
  schedule:
    # Every Sunday at 14:15 UTC: minute 15, hour 14, any day of the month, any
    # month, weekday 0 (Sunday).
    - cron: "15 14 * * 0"

# Nothing by default; the job grants only what the called workflow uses.
permissions: {}

jobs:
  scorecard:
    name: 🛡️ Scorecard
    permissions:
      # Signs the results it publishes to api.scorecard.dev.
      id-token: write

      # Uploads the results to code scanning.
      security-events: write
    uses: ${OWNER}/jj-kit/.github/workflows/scorecard.yml@${sha} # scorecard@${version}
`;
}

/**
 * Says above the jobs that a ruleset names them, where one does.
 *
 * @param repo - The new repo.
 * @returns The comment, with a blank line above it, or nothing.
 */
function describeChecks({ answers: { isPublic } }: NewRepo): string {
  return isPublic
    ? `
# Each job's \`name\` is a required check in \`.github/rulesets/main.json\`, so
# renaming one means updating the ruleset in the same PR.`
    : "";
}

/**
 * Writes an expression as GitHub's YAML takes it.
 *
 * @param expression - The expression, such as `github.ref`.
 * @returns The expression in its braces.
 */
function fill(expression: string): string {
  return `\${{ ${expression} }}`;
}

/**
 * Lists the jobs of `ci.yml` that run the repo's own scripts.
 *
 * - Its lint is uncached, unlike `pnpm lint`: typed linting makes a file's
 *   verdict depend on the types it imports, which a cache keyed by content
 *   can't see.
 *
 * @param repo - The new repo.
 * @returns The jobs, in order.
 */
function listScriptJobs({
  answers: { hasCode, isPublic, isPublished },
}: NewRepo): ScriptJob[] {
  return [
    {
      id: "lint",
      name: hasCode ? CHECK_NAMES.lint : CHECK_NAMES.format,
      runs: [
        ...(hasCode ? ["pnpm exec eslint ."] : []),
        "pnpm format:check",
        ...(isPublic ? ["pnpm badges:check"] : []),
        "pnpm agents:conventions:check",
        "pnpm agents:size",
        "pnpm kit:check",
      ],
    },
    ...(isPublished
      ? [
          {
            id: "package",
            name: CHECK_NAMES.package,
            runs: ["pnpm lint:package"],
          },
        ]
      : []),
    ...(hasCode
      ? [
          { id: "test", name: CHECK_NAMES.test, runs: ["pnpm test:coverage"] },
          {
            id: "typecheck",
            name: CHECK_NAMES.typecheck,
            runs: ["pnpm typecheck"],
          },
        ]
      : []),
  ];
}

/**
 * Pins one of the kit's actions as the kit's Renovate preset and lint read it.
 *
 * @returns The `uses:` value and its comment.
 */
function pinAction({
  name,
  repo: { kit },
}: {
  /** The action's name. */
  name: string;

  /** The new repo. */
  repo: NewRepo;
}): string {
  const { sha, version } = releaseOf({ kit, name });

  return `${OWNER}/jj-kit/actions/${name}@${sha} # ${name}@${version}`;
}
