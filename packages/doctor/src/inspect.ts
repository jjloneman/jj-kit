import type { ReleasedVersions, TagsResult } from "./tags.ts";

import { type GateReport, reportGates } from "./gates.ts";
import { type HookReport, reportHooks } from "./hooks.ts";
import {
  type IgnoreReport,
  type IgnoresResult,
  reportIgnores,
} from "./ignores.ts";
import { DOCS_URL, needsManifest, type Piece, PIECES } from "./pieces.ts";
import { findPins, pinPath, type Place } from "./pins.ts";
import { type Dependency, type Repo, toStrings } from "./repo.ts";
import { hasReason, listFailures, readSkips, toReason } from "./skips.ts";
import { compareVersions, lowEnd, sortVersions } from "./version.ts";

/** What the command says about one piece. */
export type PieceReport = {
  /** The repo's own files the piece may replace, none when it doesn't apply. */
  copies: string[];

  /** Its section of the kit's setup guide. */
  docs: string;

  /** What the kit ships it as. */
  kind: Piece["kind"];

  /** Its latest version, or `null` when that's unknown. */
  latest: null | string;

  /** Its npm name, or the action's or workflow's name. */
  name: string;

  /** The next step, ready to paste, or `null` when there's none. */
  next: null | string;

  /** Where the repo uses it. */
  places: Place[];

  /** Whether it works in public repos only. */
  publicOnly: boolean;

  /** Why it's in this state, or what it needs, when the state doesn't say. */
  reason: null | string;

  /** Whether the repo uses it, and how current it is. */
  state: State;

  /** The oldest version the repo uses, or `null` when none is known. */
  version: null | string;
};

/** What the command says about a repo. */
export type Report = {
  /** Why `--check` fails, each a message, none when it passes. */
  failures: string[];

  /** One report for each gate the `check` script may have to run. */
  gates: GateReport[];

  /** One report for each git hook the kit has a command for. */
  hooks: HookReport[];

  /** One report for each default ignore rule. */
  ignores: IgnoreReport[];

  /** Whether git could say what the repo ignores and tracks. */
  ignoresKnown: boolean;

  /** Whether the kit's latest versions could be read. */
  latestKnown: boolean;

  /** What to know that no one piece says. */
  notes: string[];

  /** One report for each piece the kit ships. */
  pieces: PieceReport[];

  /** The files that couldn't be read, so their pieces may be wrong. */
  problems: string[];
};

/** Whether a repo uses a piece, and how current it is. */
export type State =
  "in-use" | "missing" | "not-applicable" | "outdated" | "skipped";

/** What the command reads a report from. */
type InspectOptions = {
  /** What git says about the ignore rules, or why it says nothing. */
  ignores: IgnoresResult;

  /** Whether the repo is private, so the public-only pieces don't apply. */
  isPrivate: boolean;

  /** The repo. */
  repo: Repo;

  /** The kit's releases, or why they're unknown. */
  tags: TagsResult;
};

/** The patterns that exempt the kit's packages from pnpm's release age. */
const AGE_EXCLUSIONS = ["*", "@jjloneman/*", "@jjloneman/jj-kit-*"];

/** A peer's version, such as `@6.0`, but never the `@` a scope opens with. */
const PEER_VERSION = /(?<!^)@.*$/u;

/**
 * Judges every piece of the kit in a repo, every default ignore rule, whether
 * the `check` script runs each gate, and whether each git hook has a file.
 *
 * @param options - The repo, what git says about it, the kit's releases and
 *   whether it's private.
 * @returns The report.
 */
export function inspect({
  ignores,
  isPrivate,
  repo,
  tags,
}: InspectOptions): Report {
  const released = "released" in tags ? tags.released : undefined;
  const skips = readSkips(repo.manifests);

  const pieces = PIECES.map((piece) =>
    inspectPiece({ isPrivate, piece, released, repo, skips: skips.reasons })
  );

  const ignoreReports = reportIgnores({ ignores, skips: skips.reasons });
  const gates = reportGates({ pieces, repo, skips: skips.reasons });
  const hooks = reportHooks({ repo, skips: skips.reasons });
  const { minimumReleaseAge, minimumReleaseAgeExclude } = repo.workspace;
  const notes: string[] = [];

  if ("error" in tags) {
    notes.push(`The latest versions are unknown: ${tags.error}.`);
  }

  if ("unknown" in ignores) {
    notes.push(`The ignore rules are unknown: ${ignores.unknown}.`);
  }

  if (pieces.some(({ state }) => state === "missing" || state === "outdated")) {
    notes.push(
      "Each step is only the first; its link has the rest, such as what to " +
        "delete."
    );
  }

  if (
    Number(minimumReleaseAge) > 0 &&
    !toStrings(minimumReleaseAgeExclude).some((pattern) =>
      AGE_EXCLUSIONS.includes(pattern)
    )
  ) {
    notes.push(
      `pnpm-workspace.yaml's minimumReleaseAge holds back new releases of ` +
        `the kit too; exclude "@jjloneman/*", as ` +
        `${DOCS_URL}#dependency-moratorium says.`
    );
  }

  if (
    pieces.some(
      ({ kind, state }) =>
        kind !== "package" && state !== "not-applicable" && state !== "skipped"
    )
  ) {
    notes.push(
      `Renovate updates the kit's action and workflow pins only through the ` +
        `kit's preset, which ${DOCS_URL}#actions sets up.`
    );
  }

  return {
    failures: [
      ...skips.failures,
      ...listFailures({
        gates,
        hasManifest: repo.hasManifest,
        hooks,
        ignores: ignoreReports,
        pieces,
        reasons: skips.reasons,
      }),
      ...("unknown" in ignores && ignores.isFailure
        ? [`the ignore rules can't be checked: ${ignores.unknown}`]
        : []),
    ],
    gates,
    hooks,
    ignores: ignoreReports,
    ignoresKnown: !("unknown" in ignores),
    latestKnown: released !== undefined,
    notes,
    pieces,
    problems: repo.problems,
  };
}

/**
 * Says which minimum another piece must reach before this one works.
 *
 * @returns The reason, or nothing when every minimum is met.
 */
function findMinimum({
  piece,
  repo,
}: {
  /** The piece. */
  piece: Piece;

  /** The repo. */
  repo: Repo;
}): string | undefined {
  const unmet = piece.minimums?.find(({ name, version }) =>
    (repo.dependencies.get(name) ?? []).some(({ spec }) => {
      const used = lowEnd(spec);

      return (
        used !== null && compareVersions({ left: used, right: version }) < 0
      );
    })
  );

  return unmet === undefined
    ? undefined
    : `needs ${unmet.name} ${unmet.version} or later`;
}

/**
 * Builds the next step for a piece.
 *
 * @returns The step, or `null` when there's nothing to do.
 */
function findNext({
  latest,
  piece,
  places,
  released,
  repo,
  state,
}: {
  /** The latest version, when it's known. */
  latest: string | undefined;

  /** The piece. */
  piece: Piece;

  /** Where the repo uses it. */
  places: Place[];

  /** The kit's releases, when they're known. */
  released: ReleasedVersions | undefined;

  /** The repo. */
  repo: Repo;

  /** The piece's state. */
  state: State;
}): null | string {
  const { beside = "", kind, name, oldName, peers = [] } = piece;

  if (kind !== "package") {
    const isCurrent = places.every(
      ({ shaMatches, updatable }) => updatable && shaMatches !== false
    );

    return state === "not-applicable" ||
      state === "skipped" ||
      (state === "in-use" && isCurrent)
      ? null
      : `uses: ${pinPath(piece)}@${
          latest === undefined
            ? `<sha> # ${name}@<version>`
            : `${String(released?.get(name)?.get(latest))} # ${name}@${latest}`
        }`;
  }

  const suffix = latest === undefined ? "" : `@${latest}`;

  const renamed = findRenamed({ piece, repo });

  if (renamed.length > 0) {
    return (
      `replace ${String(oldName)} with ${name}${suffix} in ` +
      listFiles(renamed)
    );
  }

  if (state === "outdated") {
    const older = places.filter((place) => isOlder({ latest, place }));

    return `set ${String(latest)} in ${listFiles(older)}`;
  }

  return state === "missing"
    ? [
        "pnpm add",
        ...(repo.dependencies.get(beside)?.some(({ isDev }) => !isDev) === true
          ? []
          : ["--save-dev"]),
        "--save-exact",
        ...(repo.isWorkspace ? ["--workspace-root"] : []),
        `${name}${suffix}`,
        ...peers.filter(
          (peer) => !repo.dependencies.has(peer.replace(PEER_VERSION, ""))
        ),
      ].join(" ")
    : null;
}

/**
 * Finds where a repo still depends on a package's old name.
 *
 * @returns Each place, or none.
 */
function findRenamed({
  piece: { oldName },
  repo,
}: {
  /** The piece. */
  piece: Piece;

  /** The repo. */
  repo: Repo;
}): Dependency[] {
  return oldName === undefined ? [] : (repo.dependencies.get(oldName) ?? []);
}

/**
 * Judges one piece.
 *
 * @returns Its report.
 */
function inspectPiece({
  isPrivate,
  piece,
  released,
  repo,
  skips,
}: {
  /** Whether the repo is private. */
  isPrivate: boolean;

  /** The piece. */
  piece: Piece;

  /** The kit's releases, when they're known. */
  released: ReleasedVersions | undefined;

  /** The repo. */
  repo: Repo;

  /** Each piece the repo says it leaves out, with its reason as written. */
  skips: ReadonlyMap<string, unknown>;
}): PieceReport {
  const { anchor, isPublicOnly = false, kind, name, via } = piece;
  const skipped = skips.get(name);
  const latest = sortVersions(released?.get(name)?.keys() ?? []).at(-1);
  const renamed = findRenamed({ piece, repo });

  const places =
    kind === "package"
      ? [...(repo.dependencies.get(name) ?? []), ...renamed].map((dependency) =>
          toPlace(dependency)
        )
      : findPins({ piece, released, uses: repo.uses });

  const isBrought =
    places.length === 0 && via !== undefined && repo.dependencies.has(via);

  const unfit =
    isPublicOnly && isPrivate
      ? "works in public repos only"
      : ((kind === "package" ? needsManifest(repo) : undefined) ??
        piece.findReason(repo));

  let reason: string | undefined;
  let state: State;

  if (places.length > 0) {
    const isOutdated =
      renamed.length > 0 || places.some((place) => isOlder({ latest, place }));

    reason = findMinimum({ piece, repo });
    state = isOutdated ? "outdated" : "in-use";
  } else if (isBrought) {
    reason = `through ${via}`;
    state = "in-use";
  } else if (unfit === undefined && hasReason(skipped)) {
    reason = toReason(skipped);
    state = "skipped";
  } else {
    reason = unfit ?? findMinimum({ piece, repo });
    state = unfit === undefined ? "missing" : "not-applicable";
  }

  return {
    copies:
      state === "not-applicable" || state === "skipped"
        ? []
        : (piece.findReplaceable?.(repo) ?? []),
    docs: `${DOCS_URL}#${anchor}`,
    kind,
    latest: latest ?? null,
    name,
    next: findNext({ latest, piece, places, released, repo, state }),
    places,
    publicOnly: isPublicOnly,
    reason: reason ?? null,
    state,
    version:
      sortVersions(places.flatMap(({ version }) => version ?? [])).at(0) ??
      null,
  };
}

/**
 * Says whether a place's version is older than the latest.
 *
 * @returns Whether it is, `false` when either is unknown.
 */
function isOlder({
  latest,
  place: { version },
}: {
  /** The latest version, when it's known. */
  latest: string | undefined;

  /** The place. */
  place: Place;
}): boolean {
  return (
    latest !== undefined &&
    version !== null &&
    compareVersions({ left: version, right: latest }) < 0
  );
}

/**
 * Names each file once.
 *
 * @param places - The places in them.
 * @returns The files, separated by commas.
 */
function listFiles(places: { file: string }[]): string {
  return [...new Set(places.map(({ file }) => file))].join(", ");
}

/**
 * Turns a dependency into a place.
 *
 * @param dependency - The dependency.
 * @returns The place, with nothing a pin alone has.
 */
function toPlace({ file, spec }: Dependency): Place {
  return {
    file,
    line: null,
    shaMatches: null,
    updatable: null,
    version: lowEnd(spec),
  };
}
