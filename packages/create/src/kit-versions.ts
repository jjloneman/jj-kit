import { type ReleasedVersions, sortVersions } from "@jjloneman/jj-kit-doctor";

import type { Answers } from "./answers.ts";

import { CreateError } from "./errors.ts";

/** The newest release of each piece a repo takes, by the name it's tagged. */
export type KitVersions = ReadonlyMap<string, Release>;

/** A release of one of the kit's pieces. */
export type Release = {
  /** The commit its tag names. */
  sha: string;

  /** Its version. */
  version: string;
};

/** The prefix each of the kit's npm packages has. */
export const KIT_PREFIX = "@jjloneman/jj-kit-";

/**
 * Lists the kit's pieces a repo takes.
 *
 * @param answers - What kind of repo it is.
 * @returns Each piece's name, as its releases are tagged.
 */
export function listPieces({ hasCode, isPublic }: Answers): string[] {
  const packages = [
    "agents-conventions",
    "agents-size",
    "changesets-changelog",
    "doctor",
    ...(hasCode ? ["eslint-config"] : []),
    "git-hooks",
    "prettier-config",
    ...(isPublic ? ["readme-badges"] : []),
    ...(hasCode ? ["tsconfig", "vitest-config"] : []),
  ];

  return [
    ...packages.map((name) => `${KIT_PREFIX}${name}`),
    "owner-approval",
    "pack-release",
    "pr-title",
    "require-changeset",
    ...(isPublic ? ["scorecard"] : []),
    "setup",
    "version-or-release",
  ];
}

/**
 * Picks the newest release of each piece a repo takes.
 *
 * @returns The releases.
 * @throws {@link CreateError} When a piece has none, since the repo's own check
 *   would then fail for want of it.
 */
export function pickVersions({
  answers,
  released,
}: {
  /** What kind of repo it is. */
  answers: Answers;

  /** Every release of the kit's. */
  released: ReleasedVersions;
}): KitVersions {
  const picked = new Map<string, Release>();
  const missing: string[] = [];

  for (const name of listPieces(answers)) {
    const versions = released.get(name);
    const version = sortVersions(versions?.keys() ?? []).at(-1);
    const sha = version === undefined ? undefined : versions?.get(version);

    if (version === undefined || sha === undefined) {
      missing.push(name);
    } else {
      picked.set(name, { sha, version });
    }
  }

  if (missing.length > 0) {
    throw new CreateError(
      `jj-kit hasn't released ${missing.join(" or ")} yet, which the repo's ` +
        "own check needs; nothing was written"
    );
  }

  return picked;
}
