import type { GateReport } from "./gates.ts";
import type { HookReport } from "./hooks.ts";
import type { IgnoreReport, IgnoreState } from "./ignores.ts";
import type { PieceReport, Report, State } from "./inspect.ts";
import type { Place } from "./pins.ts";

/** Each state, in the order it's printed, and its heading. */
const SECTIONS: readonly [State, string][] = [
  ["outdated", "Outdated"],
  ["missing", "Missing"],
  ["in-use", "In use"],
  ["skipped", "Skipped"],
  ["not-applicable", "Not applicable"],
];

/**
 * Each state of an ignore rule, a gate or a git hook, in the order it's
 * printed, and its name, but for unknown, since either every rule is and a
 * note says why, or none is.
 */
const RULE_STATES: readonly [IgnoreState, string][] = [
  ["to-fix", "to fix"],
  ["skipped", "skipped"],
  ["in-place", "in place"],
  ["not-applicable", "not applicable"],
];

/** The states whose rules, gates and hooks are counted, but not listed. */
const COUNTED_ONLY: readonly IgnoreState[] = ["in-place", "not-applicable"];

/** The heading over what fails the check, printed under `--check` only. */
const FAILURES_HEADING = "Fails --check";

/** Where to run steps that name files, after a count of what needs them. */
const ROOT_HINT = "; take each step from the repo's root";

/** The space before each piece. */
const INDENT = "  ";

/** The space between the longest name and what follows it. */
const GAP = 2;

/**
 * Prints a report for a person, or an agent reading the terminal.
 *
 * @returns The text, ending in a newline.
 */
export function formatReport({
  isCheck,
  report: { failures, gates, hooks, ignores, ignoresKnown, notes, pieces },
  title,
}: {
  /** Whether to list what fails the check, as `--check` does. */
  isCheck: boolean;

  /** The report. */
  report: Report;

  /** The repo's name, which opens the summary. */
  title: string;
}): string {
  const groups = SECTIONS.map(([state, heading]) => ({
    heading,
    members: pieces.filter((piece) => piece.state === state),
  }));

  const summary = groups
    .map(
      ({ heading, members }) =>
        `${String(members.length)} ${heading.toLowerCase()}`
    )
    .join(", ");

  const width = Math.max(...pieces.map(({ name }) => name.length)) + GAP;

  const sections = groups
    .filter(({ members }) => members.length > 0)
    .map(({ heading, members }) =>
      [
        heading,
        ...members.flatMap((piece) => formatPiece({ piece, width })),
      ].join("\n")
    );

  return `${[
    `${title}: ${summary}`,
    ...sections,
    ...(ignoresKnown
      ? [
          formatRules({
            heading: "Ignore rules",
            hint: ROOT_HINT,
            rules: ignores,
          }),
        ]
      : []),
    formatRules({ heading: "Check script", rules: gates }),
    formatRules({ heading: "Git hooks", hint: ROOT_HINT, rules: hooks }),
    ...(isCheck && failures.length > 0
      ? [
          [
            FAILURES_HEADING,
            ...failures.map((failure) => `${INDENT}${failure}`),
          ].join("\n"),
        ]
      : []),
    ...notes.map((note) => `Note: ${note}`),
  ].join("\n\n")}\n`;
}

/**
 * Describes a place and anything wrong with its pin.
 *
 * @param place - The place.
 * @returns Such as `.github/workflows/ci.yml:12, 0.1.0`.
 */
function describePlace(place: Place): string {
  const { file, line, shaMatches, updatable, version } = place;

  return [
    line === null ? file : `${file}:${String(line)}`,
    version ?? "version unknown",
    ...(shaMatches === false ? ["its commit isn't that version's"] : []),
    ...(updatable === false ? ["Renovate can't update this pin"] : []),
  ].join(", ");
}

/**
 * Prints one piece: its name and version, then what to do about it.
 *
 * @returns The lines.
 */
function formatPiece({
  piece: {
    copies,
    docs,
    latest,
    name,
    next,
    places,
    publicOnly,
    reason,
    state,
    version,
  },
  width,
}: {
  /** The piece's report. */
  piece: PieceReport;

  /** The column the versions start at. */
  width: number;
}): string[] {
  const used = version ?? "version unknown";
  const newest = latest ?? "version unknown";

  const summary = {
    "in-use": places.length === 0 ? String(reason) : used,
    missing: newest,
    "not-applicable": String(reason),
    outdated: `${used} -> ${newest}`,
    skipped: String(reason),
  }[state];

  const isShown = state === "missing" || state === "outdated";
  const isReasonLeft = reason !== null && summary !== reason;

  const details = [
    ...places
      .filter((place) => state === "outdated" || isSuspect(place))
      .map((place) => `in ${describePlace(place)}`),
    ...(copies.length === 0 ? [] : [`may replace ${copies.join(", ")}`]),
    ...(isReasonLeft ? [reason] : []),
    ...(next === null ? [] : [next]),
    ...(state === "in-use" ? [] : [docs]),
  ];

  return [
    `${INDENT}${name.padEnd(width)}${summary}${
      isShown && publicOnly ? " (public repos only)" : ""
    }`,
    ...details.map((detail) => `${INDENT}${INDENT}${detail}`),
  ];
}

/**
 * Prints the ignore rules, the gates or the git hooks: a count of each state,
 * then each one that needs something or is left out.
 *
 * @returns The part of the report.
 */
function formatRules({
  heading,
  hint = "",
  rules,
}: {
  /** What the part is about. */
  heading: string;

  /** What to say after the count when there are steps to take. */
  hint?: string;

  /** Every rule's, gate's or hook's report. */
  rules: (GateReport | HookReport | IgnoreReport)[];
}): string {
  const groups = RULE_STATES.map(([state, label]) => ({
    label,
    members: rules.filter((rule) => rule.state === state),
    state,
  })).filter(({ members }) => members.length > 0);

  const summary = groups
    .map(({ label, members }) => `${String(members.length)} ${label}`)
    .join(", ");

  const listed = groups.flatMap(({ members, state }) =>
    COUNTED_ONLY.includes(state) ? [] : members
  );

  const width = Math.max(...listed.map(({ name }) => name.length)) + GAP;

  const steps = listed.some(({ next }) => next.length > 0) ? hint : "";

  return [
    `${heading}: ${summary}${steps}`,
    ...listed.flatMap(({ name, next, reason, state }) => [
      `${INDENT}${name.padEnd(width)}${
        state === "to-fix" ? "" : `${state}: `
      }${String(reason)}`,
      ...next.map((step) => `${INDENT}${INDENT}${step}`),
    ]),
  ].join("\n");
}

/**
 * Says whether a pin needs a look even when its version is current.
 *
 * @param place - The place.
 * @returns Whether its commit or its form is wrong.
 */
function isSuspect({ shaMatches, updatable }: Place): boolean {
  return updatable === false || shaMatches === false;
}
