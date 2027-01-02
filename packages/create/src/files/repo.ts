import type { Answers } from "../answers.ts";
import type { KitVersions, Release } from "../kit-versions.ts";

/** One file to write. */
export type NewFile = {
  /** Whether git and the shell may run it. */
  isExecutable?: boolean;

  /** Its path from the repo's root, with forward slashes. */
  path: string;

  /** Its whole text. */
  text: string;
};

/** Everything the written files depend on. */
export type NewRepo = {
  /** What kind of repo it is. */
  answers: Answers;

  /** The newest release of each of the kit's pieces it takes. */
  kit: KitVersions;

  /** Its npm name, with any scope. */
  packageName: string;

  /** Its name on GitHub. */
  repoName: string;

  /** The year its license starts from. */
  year: number;
};

/** The GitHub account every repo is made under. */
export const OWNER = "jjloneman";

/**
 * {@link OWNER}'s user ID, as `gh api users/jjloneman --jq .id` prints it,
 * which stays the same if the login is ever renamed.
 */
export const OWNER_ID = "16791848";

/** The owner's name, for the license and the manifest. */
export const OWNER_NAME = "JJ Loneman";

/**
 * Looks up the release of a piece.
 *
 * @returns The release.
 * @throws When the repo doesn't take the piece, which is a bug here.
 */
export function releaseOf({
  kit,
  name,
}: {
  /** The releases picked for the repo. */
  kit: KitVersions;

  /** The piece's name, as its releases are tagged. */
  name: string;
}): Release {
  const release = kit.get(name);

  if (release === undefined) {
    throw new Error(`no release was picked for ${name}`);
  }

  return release;
}
