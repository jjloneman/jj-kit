import {
  type Alias,
  type Document,
  isAlias,
  isScalar,
  LineCounter,
  type Pair,
  parseDocument,
  type Scalar,
  visit,
} from "yaml";

/** One `uses:` in a workflow or an action. */
export type Use = {
  /**
   * The text after the value on its last line, such as `# setup@0.2.0`, or for
   * an alias the text after its anchor's value.
   */
  comment: string;

  /** The file's path from the repo's root. */
  file: string;

  /** Whether the kit's Renovate preset can read the line, and so update it. */
  isRenovatable: boolean;

  /** The value's line, counted from 1. */
  line: number;

  /** What it runs, such as `actions/checkout@v7.0.1`. */
  value: string;
};

/**
 * The regexes `renovate/actions.json` finds the kit's pins with, an action's
 * then a reusable workflow's, which a test holds equal to the preset's own.
 */
export const RENOVATE_PATTERNS: readonly string[] = [
  [
    String.raw`uses:[ \t]*['"]?jjloneman/jj-kit/actions/(?<action>[\w-]+)`,
    String.raw`@(?<currentDigest>[0-9a-f]{40})['"]?[ \t]+#[ \t]*[\w.-]+`,
    String.raw`@(?<currentValue>\d+\.\d+\.\d+`,
    String.raw`(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?)(?:$|[^\w.+-])`,
  ].join(""),
  [
    String.raw`uses:[ \t]*['"]?jjloneman/jj-kit/\.github/workflows/`,
    String.raw`(?<workflow>[a-z0-9_-]+)\.yml`,
    String.raw`@(?<currentDigest>[0-9a-f]{40})['"]?[ \t]+#[ \t]*[\w.-]+`,
    String.raw`@(?<currentValue>\d+\.\d+\.\d+`,
    String.raw`(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?)(?:$|[^\w.+-])`,
  ].join(""),
];

/** The same patterns, compiled for one line of text. */
const RENOVATE_LINES = RENOVATE_PATTERNS.map(
  (pattern) => new RegExp(pattern, "u")
);

/**
 * Lists every `uses:` in a YAML file, read as YAML, so one inside a comment
 * or a script doesn't count.
 *
 * @returns Each `uses:`, in the file's order, or why the file can't be read.
 */
export function parseUses({
  file,
  text,
}: {
  /** The file's path from the repo's root. */
  file: string;

  /** The file's text. */
  text: string;
}): string | Use[] {
  const lineCounter = new LineCounter();
  const document = parseDocument(text, { lineCounter });
  const [error] = document.errors;

  if (error !== undefined) {
    return error.message.split("\n", 1).join("");
  }

  const lines = text.split(/\r?\n/u);
  const uses: Use[] = [];

  visit(document, {
    Map(_key, map) {
      for (const pair of map.items) {
        const scalar = readScalar({ document, pair });

        if (scalar !== undefined) {
          // An alias has its own line, but its comment is its anchor's.
          const written = pair.value as Alias | Scalar;
          const [start] = written.range as [number, number, number];
          const [, end] = scalar.range as [number, number, number];
          const { line } = lineCounter.linePos(start);

          uses.push({
            comment: text.slice(end).split(/\r?\n/u, 1).join("").trim(),
            file,
            isRenovatable:
              !isAlias(written) &&
              lines
                .slice(line - 1, line)
                .some((source) =>
                  RENOVATE_LINES.some((regex) => regex.test(source))
                ),
            line,
            value: scalar.value,
          });
        }
      }
    },
  });

  return uses;
}

/**
 * Reads the text a `uses` key holds, following an alias to its anchor.
 *
 * @returns The scalar, or nothing for another key or another kind of value.
 */
function readScalar({
  document,
  pair,
}: {
  /** The file, which resolves an alias. */
  document: Document;

  /** One key and its value. */
  pair: Pair;
}): Scalar<string> | undefined {
  if (!isScalar(pair.key) || pair.key.value !== "uses") {
    return undefined;
  }

  const value = isAlias(pair.value) ? pair.value.resolve(document) : pair.value;

  return isScalar(value) && typeof value.value === "string"
    ? (value as Scalar<string>)
    : undefined;
}
