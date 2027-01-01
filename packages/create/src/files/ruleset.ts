import type { NewRepo } from "./repo.ts";

import { listChecks } from "./workflows.ts";

/** Where the ruleset is kept, from the repo's root. */
export const RULESET_PATH = ".github/rulesets/main.json";

/** The ruleset's name on GitHub. */
export const RULESET_NAME = "Protect main";

/**
 * GitHub Actions' app ID, which a required check names so that no other app
 * can report it; it's the one each run's check shows in GitHub's API.
 */
const ACTIONS_APP_ID = 15_368;

/**
 * Builds the ruleset that protects `main`: a squash-merged pull request, its
 * review threads resolved and every check passing, with no force push.
 *
 * @param repo - The new repo.
 * @returns The file's text, as GitHub's API takes it.
 */
export function buildRuleset(repo: NewRepo): string {
  const checks = listChecks(repo)
    .map(
      (context) =>
        `          { "context": "${context}", ` +
        `"integration_id": ${String(ACTIONS_APP_ID)} }`
    )
    .join(",\n");

  return `{
  "bypass_actors": [],
  "conditions": {
    "ref_name": { "exclude": [], "include": ["~DEFAULT_BRANCH"] }
  },
  "enforcement": "active",
  "name": "${RULESET_NAME}",
  "rules": [
    { "type": "deletion" },
    { "type": "non_fast_forward" },
    {
      "parameters": {
        "allowed_merge_methods": ["squash"],
        "dismiss_stale_reviews_on_push": false,
        "require_code_owner_review": false,
        "require_extra_approval_for_unattributed_changes": true,
        "require_last_push_approval": false,
        "required_approving_review_count": 0,
        "required_review_thread_resolution": true,
        "required_reviewers": []
      },
      "type": "pull_request"
    },
    {
      "parameters": {
        "do_not_enforce_on_create": false,
        "required_status_checks": [
${checks}
        ],
        "strict_required_status_checks_policy": false
      },
      "type": "required_status_checks"
    },
    { "type": "required_linear_history" }
  ],
  "target": "branch"
}
`;
}
