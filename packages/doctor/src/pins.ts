import type { Piece } from "./pieces.ts";
import type { ReleasedVersions } from "./tags.ts";
import type { Use } from "./uses.ts";

import { sortVersions } from "./version.ts";

/** One place a repo uses a piece. */
export type Place = {
  /** The file, from the repo's root. */
  file: string;

  /** The line, counted from 1, or `null` for a package. */
  line: null | number;

  /**
   * Whether the pinned commit is the one its version's tag names, or `null`
   * when there's no commit, version or tag list to compare.
   */
  shaMatches: boolean | null;

  /**
   * Whether Renovate can update the pin through the kit's preset, or `null`
   * for a package, which its own npm support updates.
   */
  updatable: boolean | null;

  /** The version, or `null` when nothing there says it. */
  version: null | string;
};

/** The kit's repository, as a `uses:` names it. */
const KIT = "jjloneman/jj-kit";

/** The end of a version, so `0.3.0-beta.1` isn't read as `0.3.0`. */
const VERSION_END = String.raw`(?![\w.+-])`;

/** A release's name, such as `setup@0.2.0`. */
const RELEASE = String.raw`(?<name>[\w.-]+)@(?<version>\d+\.\d+\.\d+)`;

/** A pin's comment, which names the release its commit is. */
const PIN_COMMENT = new RegExp(String.raw`^#\s*${RELEASE}${VERSION_END}`, "u");

/** The name in a pin's comment, whatever its version, a prerelease included. */
const PIN_NAME = /^#\s*(?<name>[\w.-]+)@/u;

/** A `uses:` ref that is a release's tag. */
const TAG_REF = new RegExp(`^${RELEASE}$`, "u");

/** A full commit SHA. */
const COMMIT = /^[0-9a-f]{40}$/u;

/**
 * Reads the kit pins of one action or reusable workflow.
 *
 * - The comment's version is trusted, as Renovate trusts it, and compared with
 *   the tag; without one, the version comes from a tag on the commit.
 *
 * @returns Each place that uses it.
 */
export function findPins({
  piece,
  released,
  uses,
}: {
  /** The action or workflow. */
  piece: Piece;

  /** The kit's releases, when they're known. */
  released: ReleasedVersions | undefined;

  /** Every `uses:` in the repo. */
  uses: Use[];
}): Place[] {
  const start = `${pinPath(piece)}@`;
  const versions = released?.get(piece.name);

  // GitHub reads an owner and a repo in any letter case.
  return uses
    .filter(({ value }) => value.toLowerCase().startsWith(start))
    .map(({ comment, file, isRenovatable, line, value }) => {
      const ref = value.slice(start.length);

      const named = [PIN_COMMENT.exec(comment), TAG_REF.exec(ref)].find(
        (match) => match?.groups?.name === piece.name
      )?.groups?.version;

      const version =
        named ??
        sortVersions(versions?.keys() ?? [])
          .filter((candidate) => versions?.get(candidate) === ref)
          .at(-1) ??
        null;

      return {
        file,
        line,
        shaMatches:
          versions === undefined || version === null || !COMMIT.test(ref)
            ? null
            : versions.get(version) === ref,
        updatable:
          isRenovatable && PIN_NAME.exec(comment)?.groups?.name === piece.name,
        version,
      };
    });
}

/**
 * Builds the path a `uses:` names an action or reusable workflow by.
 *
 * @param piece - The action or workflow.
 * @returns The path, without a ref.
 */
export function pinPath({ kind, name }: Piece): string {
  return kind === "action"
    ? `${KIT}/actions/${name}`
    : `${KIT}/.github/workflows/${name}.yml`;
}
