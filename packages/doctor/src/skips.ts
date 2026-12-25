import type { PieceReport } from "./inspect.ts";

import { isSettings, type Settings } from "./repo.ts";

/** What a repo says it leaves out of the kit on purpose. */
export type Skips = {
  /** What's wrong with the list itself, each a reason `--check` fails. */
  failures: string[];

  /** Each listed piece's reason as written, by the piece's name. */
  reasons: ReadonlyMap<string, unknown>;
};

/** The `package.json` key the kit's settings live under. */
const KIT_KEY = "jj-kit";

/** The root manifest, the only one whose skip list is read. */
const ROOT_MANIFEST = "package.json";

/** The skip list, as the messages name it. */
const LIST = `${ROOT_MANIFEST}'s ${KIT_KEY}.skip`;

/** The scope and prefix a kit package's name opens with. */
const PACKAGE_PREFIX = "@jjloneman/jj-kit-";

/**
 * Says whether a skip's value gives a reason.
 *
 * @param reason - The value as written.
 * @returns Whether it's text with more than whitespace in it.
 */
export function hasReason(reason: unknown): reason is string {
  return typeof reason === "string" && reason.trim() !== "";
}

/**
 * Lists why `--check` fails: each missing piece, and each skip that isn't one
 * of a missing piece with a reason.
 *
 * @returns Each failure's message, the pieces' first, in their order.
 */
export function listFailures({
  hasManifest,
  pieces,
  reasons,
}: {
  /** Whether the repo has a root `package.json`, where the list goes. */
  hasManifest: boolean;

  /** Every piece's report. */
  pieces: PieceReport[];

  /** Each listed piece's reason as written, by the piece's name. */
  reasons: ReadonlyMap<string, unknown>;
}): string[] {
  const names = new Set(pieces.map(({ name }) => name));

  return [
    ...pieces.flatMap(
      (piece) => judgePiece({ hasManifest, piece, reasons }) ?? []
    ),
    ...[...reasons.keys()]
      .filter((name) => !names.has(name))
      .map((name) => {
        const full = `${PACKAGE_PREFIX}${name}`;
        const hint = names.has(full) ? `; did you mean "${full}"?` : "";

        return (
          `${LIST} lists "${name}", which isn't a piece this version ` +
          `knows${hint}`
        );
      }),
  ];
}

/**
 * Reads the skip list from a repo's manifests.
 *
 * - Only the root's is read, since a piece is set up once for the repo, so a
 *   member's list is a failure rather than a silent no-op.
 *
 * @param manifests - Each workspace `package.json`, by its path.
 * @returns The list, and what's wrong with it.
 */
export function readSkips(manifests: ReadonlyMap<string, Settings>): Skips {
  const failures: string[] = [];
  let reasons = new Map<string, unknown>();

  for (const [file, manifest] of manifests) {
    const kit = manifest[KIT_KEY];
    const skip = isSettings(kit) ? kit.skip : undefined;

    if (file !== ROOT_MANIFEST) {
      if (skip !== undefined) {
        failures.push(
          `${file}'s ${KIT_KEY}.skip is never read; move it to the root ` +
            ROOT_MANIFEST
        );
      }
    } else if (kit !== undefined && !isSettings(kit)) {
      failures.push(`${ROOT_MANIFEST}'s ${KIT_KEY} isn't an object`);
    } else if (isSettings(skip)) {
      // Own entries only, so a key such as `constructor` is just a name.
      reasons = new Map(Object.entries(skip));
    } else if (skip !== undefined) {
      failures.push(`${LIST} isn't an object of piece names and reasons`);
    }
  }

  return { failures, reasons };
}

/**
 * Says why one piece fails `--check`, if it does.
 *
 * @returns The failure's message, or nothing when the piece passes.
 */
function judgePiece({
  hasManifest,
  piece: { name, publicOnly, reason, state },
  reasons,
}: {
  /** Whether the repo has a root `package.json`, where the list goes. */
  hasManifest: boolean;

  /** The piece's report. */
  piece: PieceReport;

  /** Each listed piece's reason as written, by the piece's name. */
  reasons: ReadonlyMap<string, unknown>;
}): string | undefined {
  if (!reasons.has(name)) {
    // Each way out the repo really has: no list without a manifest to hold it.
    const skip = hasManifest ? `, or list it in ${LIST} with a reason` : "";
    const flag = publicOnly ? ", or pass --private if the repo is private" : "";

    return state === "missing"
      ? `${name} is missing; set it up${skip}${flag}`
      : undefined;
  }

  return {
    "in-use": `${LIST} lists ${name}, which the repo uses; remove the skip`,
    missing: `${LIST} gives ${name} no reason; say why the repo leaves it out`,
    "not-applicable":
      `${LIST} lists ${name}, which is already not applicable ` +
      `(${String(reason)}); remove the skip`,
    outdated: `${LIST} lists ${name}, which the repo uses; remove the skip`,
    skipped: undefined,
  }[state];
}
