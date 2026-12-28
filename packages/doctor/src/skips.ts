import type { GateReport } from "./gates.ts";
import type { HookReport } from "./hooks.ts";
import type { IgnoreReport } from "./ignores.ts";
import type { PieceReport } from "./inspect.ts";

import { isSettings, type Settings } from "./repo.ts";

/** What a repo says it leaves out of the kit on purpose. */
export type Skips = {
  /** What's wrong with the list itself, each a reason `--check` fails. */
  failures: string[];

  /** Each listed name's reason as written, whatever it names. */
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
 * Lists why `--check` fails: each missing piece, each ignore rule to fix, each
 * gate the `check` script isn't seen to run, each git hook to fix, and each
 * skip that isn't one of those with a reason.
 *
 * @returns Each failure's message: the pieces', the rules', the gates', the
 *   hooks', then the skips'.
 */
export function listFailures({
  gates,
  hasManifest,
  hooks,
  ignores,
  pieces,
  reasons,
}: {
  /** Every gate's report. */
  gates: GateReport[];

  /** Whether the repo has a root `package.json`, where the list goes. */
  hasManifest: boolean;

  /** Every git hook's report. */
  hooks: HookReport[];

  /** Every ignore rule's report. */
  ignores: IgnoreReport[];

  /** Every piece's report. */
  pieces: PieceReport[];

  /** Each listed name's reason as written. */
  reasons: ReadonlyMap<string, unknown>;
}): string[] {
  const names = new Set(
    [...pieces, ...ignores, ...gates, ...hooks].map(({ name }) => name)
  );

  return [
    ...pieces.flatMap(
      (piece) => judgePiece({ hasManifest, piece, reasons }) ?? []
    ),
    ...ignores.flatMap(
      (ignore) => judgeIgnore({ hasManifest, ignore, reasons }) ?? []
    ),
    ...gates.flatMap(
      (gate) =>
        judgeSetup({
          hasManifest,
          inPlace: "the check script already runs",
          reasons,
          setup: gate,
          step: gate.next.join("; "),
        }) ?? []
    ),
    ...hooks.flatMap(
      (hook) =>
        judgeSetup({
          hasManifest,
          inPlace: "the repo already has",
          reasons,
          setup: hook,

          // A shell command wouldn't paste from the middle of a sentence.
          step: "take its steps",
        }) ?? []
    ),
    ...[...reasons.keys()]
      .filter((name) => !names.has(name))
      .map((name) => {
        const full = [
          `${PACKAGE_PREFIX}${name}`,
          `${name}/`,
          `check/${name}`,
          `hooks/${name}`,
        ].find((known) => names.has(known));

        const hint = full === undefined ? "" : `; did you mean "${full}"?`;

        return (
          `${LIST} lists "${name}", which isn't a piece, ignore rule, gate ` +
          `or hook this version knows${hint}`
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
      failures.push(`${LIST} isn't an object of names and reasons`);
    }
  }

  return { failures, reasons };
}

/**
 * Writes a skip's reason on one line, since the report prints it in a row.
 *
 * @param reason - The reason as written.
 * @returns The line.
 */
export function toReason(reason: string): string {
  return reason.trim().replaceAll(/\s+/gu, " ");
}

/**
 * Says how to leave something out, where the repo has a list to put it in.
 *
 * @returns The end of a failure's message, empty with no list.
 */
function describeSkip({
  hasManifest,
  name = "it",
}: {
  /** Whether the repo has a root `package.json`. */
  hasManifest: boolean;

  /** What to call it, when "it" could be read as something else. */
  name?: string;
}): string {
  return hasManifest ? `, or list ${name} in ${LIST} with a reason` : "";
}

/**
 * Says that a skip is of something the repo has no use for.
 *
 * @returns The failure's message.
 */
function describeUnfit({
  name,
  reason,
}: {
  /** The name the list gives. */
  name: string;

  /** Why it doesn't apply. */
  reason: null | string;
}): string {
  return (
    `${LIST} lists ${name}, which is already not applicable ` +
    `(${String(reason)}); remove the skip`
  );
}

/**
 * Says why one ignore rule fails `--check`, if it does.
 *
 * @returns The failure's message, or nothing when the rule passes.
 */
function judgeIgnore({
  hasManifest,
  ignore: { name, reason, state },
  reasons,
}: {
  /** Whether the repo has a root `package.json`, where the list goes. */
  hasManifest: boolean;

  /** The rule's report. */
  ignore: IgnoreReport;

  /** Each listed name's reason as written. */
  reasons: ReadonlyMap<string, unknown>;
}): string | undefined {
  if (!reasons.has(name)) {
    return state === "to-fix"
      ? `${name} is ${String(reason)}; take its steps` +
          describeSkip({ hasManifest })
      : undefined;
  }

  return {
    "in-place":
      `${LIST} lists ${name}, which the repo already ignores; ` +
      `remove the skip`,
    "not-applicable": describeUnfit({ name, reason }),
    skipped: undefined,
    "to-fix": `${LIST} gives ${name} no reason; say why the repo leaves it out`,
    unknown: undefined,
  }[state];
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
    const skip = describeSkip({ hasManifest });
    const flag = publicOnly ? ", or pass --private if the repo is private" : "";

    return state === "missing"
      ? `${name} is missing; set it up${skip}${flag}`
      : undefined;
  }

  return {
    "in-use": `${LIST} lists ${name}, which the repo uses; remove the skip`,
    missing: `${LIST} gives ${name} no reason; say why the repo leaves it out`,
    "not-applicable": describeUnfit({ name, reason }),
    outdated: `${LIST} lists ${name}, which the repo uses; remove the skip`,
    skipped: undefined,
  }[state];
}

/**
 * Says why one gate or git hook fails `--check`, if it does.
 *
 * @returns The failure's message, or nothing when it passes.
 */
function judgeSetup({
  hasManifest,
  inPlace,
  reasons,
  setup: { name, reason, state },
  step,
}: {
  /** Whether the repo has a root `package.json`, where the list goes. */
  hasManifest: boolean;

  /** What a skip of one in place says of it, after "which". */
  inPlace: string;

  /** Each listed name's reason as written. */
  reasons: ReadonlyMap<string, unknown>;

  /** The gate's or hook's report. */
  setup: GateReport | HookReport;

  /** What to do about one to fix. */
  step: string;
}): string | undefined {
  if (!reasons.has(name)) {
    return state === "to-fix"
      ? `${name}: ${String(reason)}; ${step}` +
          describeSkip({ hasManifest, name })
      : undefined;
  }

  return {
    "in-place": `${LIST} lists ${name}, which ${inPlace}; remove the skip`,
    "not-applicable": describeUnfit({ name, reason }),
    skipped: undefined,
    "to-fix": `${LIST} gives ${name} no reason; say why the repo leaves it out`,
  }[state];
}
