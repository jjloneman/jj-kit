/*
 * The versions a new repo starts on of everything the kit doesn't release.
 *
 * - They're the ones jj-kit itself runs, so a new repo starts on a set the
 *   kit's own CI has passed.
 *
 * - `tool-versions.agreement.test.ts` holds the npm packages and pnpm to
 *   jj-kit's own. No test holds the action pins, since Renovate bumps those in
 *   a pull request apart from jj-kit's.
 *
 * - Renovate finds them through the custom managers in `renovate.json5`, which
 *   read each line here as it's written.
 */

/** An action of another publisher's, pinned as a workflow writes it. */
export type ActionPin = {
  /** The full commit SHA. */
  sha: string;

  /** The exact tag that names the commit. */
  tag: string;
};

/** The npm packages, by name, and pnpm itself. */
export const TOOL_VERSIONS = {
  "@arethetypeswrong/cli": "0.18.6",
  "@changesets/cli": "3.2.0",
  "@types/node": "26.6.12",
  "@typescript-eslint/utils": "8.76.0",
  "@vitest/coverage-v8": "5.1.2",
  eslint: "10.17.0",
  jiti: "2.7.0",
  pnpm: "12.30.1",
  prettier: "3.10.3",
  publint: "0.3.25",
  tsdown: "0.23.10",
  typescript: "6.0.3",
  vitest: "5.1.2",
} as const;

/** A package a new repo takes its version of from here. */
export type Tool = keyof typeof TOOL_VERSIONS;

/** The actions of other publishers the written workflows run. */
export const ACTION_PINS: Record<
  "actions/checkout" | "actions/setup-node",
  ActionPin
> = {
  "actions/checkout": {
    sha: "3d3c42e5aac5ba805825da76410c181273ba90b1",
    tag: "v7.0.1",
  },
  "actions/setup-node": {
    sha: "8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce",
    tag: "v7.2.0",
  },
};
