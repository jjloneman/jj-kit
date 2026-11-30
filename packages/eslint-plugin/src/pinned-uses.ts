import type { KitRule } from "./kit-rule.ts";

/** A container image pinned by its `sha256` digest. */
const DOCKER_PIN = /^docker:\/\/[^\s@]+@sha256:[0-9a-f]{64}$/u;

/**
 * One segment of a local path or a SHA pin's `<owner>/<repo>[/<path>]`, in
 * `\w`, `.` or `-`, but not `.` or `..` alone, which could climb out of it.
 */
const SEGMENT = String.raw`(?!\.\.?(?:[/@]|$))[\w.-]+`;

/**
 * A path inside the repo, such as `./.github/workflows/ci.yml`, with no `.` or
 * `..` segment.
 */
const LOCAL_PATH = new RegExp(
  String.raw`^\.\/${SEGMENT}(?:\/${SEGMENT})*$`,
  "u"
);

/**
 * `<owner>/<repo>[/<path>]@<sha>`, pinned by a full 40-character SHA, with no
 * `.` or `..` segment, which would climb out of the action's repo.
 */
const SHA_PIN = new RegExp(
  String.raw`^${SEGMENT}\/${SEGMENT}(?:\/${SEGMENT})*@[0-9a-f]{40}$`,
  "u"
);

/**
 * What follows a SHA pin up to the end of its line: its exact tag, which
 * Renovate reads; sticky, so it tests from the pin's end without copying the
 * rest of the file.
 */
const TAG_COMMENT = /[ \t]+# v\d+\.\d+\.\d+(?:\r?\n|$)/uy;

/** A `uses: <value>` pair with a value of any kind. */
type UsesPair = {
  /** The pair's `uses` key, which may carry an anchor or a tag. */
  key: YamlNode;

  /**
   * The pair's value: a scalar such as `actions/checkout@<sha>`, one wrapped
   * in a tag or an anchor, an alias, or a mapping or sequence; `null` when
   * it's empty.
   */
  value: null | YamlNode;
};

/** The parts of a YAML node this rule reads, of any kind. */
type YamlNode = {
  /** Where the node starts and ends, quotes included. */
  loc: {
    /** The position just past its last character. */
    end: { column: number; line: number };

    /** The position of its first character. */
    start: { column: number; line: number };
  };

  /** The source offsets of its first character and just past its last. */
  range: [number, number];

  /** The node's kind, such as `YAMLScalar` or `YAMLMapping`. */
  type: string;

  /** A scalar's parsed value; other kinds have none. */
  value?: unknown;
};

/**
 * Tells whether a value is a YAML AST node: an object with a `type`, a
 * `range` and a `loc`; an empty key or value is `null` instead.
 *
 * @param node - the value to check.
 * @returns whether it's a node.
 */
function isNode(node: unknown): node is YamlNode {
  return (
    typeof node === "object" &&
    node !== null &&
    "type" in node &&
    "range" in node &&
    "loc" in node
  );
}

/**
 * Tells whether a `YAMLPair` node is `uses:`, read through any anchor or tag
 * on the key, with a value of any kind or none.
 *
 * - The listener's parameter is `unknown`, since ESLint's types know only
 *   ESTree nodes; this one guard narrows it.
 *
 * @param pair - the pair node ESLint visited.
 * @returns whether the rule checks it.
 */
function isUsesPair(pair: unknown): pair is UsesPair {
  return (
    typeof pair === "object" &&
    pair !== null &&
    "key" in pair &&
    "value" in pair &&
    isNode(pair.key) &&
    unwrapMeta(pair.key)?.value === "uses" &&
    (pair.value === null || isNode(pair.value))
  );
}

/**
 * Unwraps a key's or a value's tag or anchor, such as `&checkout` or `!!str`,
 * to the node it marks, which GitHub reads as the plain key or value.
 *
 * @param node - the key or value as parsed.
 * @returns the node under any tag or anchor, or `null` when it marks nothing.
 */
function unwrapMeta(node: YamlNode): null | YamlNode {
  if (node.type !== "YAMLWithMeta") {
    return node;
  }

  return isNode(node.value) ? node.value : null;
}

/**
 * Reports a `uses:` that an upstream could move: one that's neither a local
 * path, a digest-pinned image nor a full-SHA pin with its `# vX.Y.Z` tag on the
 * same line.
 *
 * - Not fixable: the SHA has to be looked up from the tag.
 *
 * - Left out of `recommended`, which a repo extends for its JavaScript and
 *   TypeScript files; a repo turns it on for its GitHub YAML.
 */
export const PINNED_USES: KitRule = {
  /**
   * Builds the rule's listeners for one linted file.
   *
   * @param context - the rule context for the file being linted.
   * @returns the listeners, keyed by the AST node they visit.
   */
  create(context) {
    return {
      /**
       * Checks one `key: value` pair, when its key is `uses`.
       *
       * - A scalar is checked through any tag or anchor on it, and a number or
       *   a boolean is reported as unpinned too.
       *
       * - An alias is reported, since the rule can't follow it to its anchor,
       *   so an unpinned value can't hide behind one.
       *
       * - An empty value, or a bare anchor or tag, is reported, as `~` is,
       *   since GitHub can't run it.
       *
       * @param pair - a YAML pair node.
       */
      YAMLPair(pair: unknown) {
        if (!isUsesPair(pair)) {
          return;
        }

        const value = pair.value === null ? null : unwrapMeta(pair.value);

        if (value === null) {
          context.report({ loc: pair.key.loc, messageId: "empty" });

          return;
        }

        if (value.type === "YAMLAlias") {
          context.report({ loc: value.loc, messageId: "alias" });

          return;
        }

        if (value.type !== "YAMLScalar") {
          return;
        }

        const uses = String(value.value);

        if (LOCAL_PATH.test(uses) || DOCKER_PIN.test(uses)) {
          return;
        }

        if (!SHA_PIN.test(uses)) {
          context.report({ data: { uses }, loc: value.loc, messageId: "sha" });

          return;
        }

        TAG_COMMENT.lastIndex = value.range[1];

        if (!TAG_COMMENT.test(context.sourceCode.text)) {
          context.report({ data: { uses }, loc: value.loc, messageId: "tag" });
        }
      },
    };
  },
  meta: {
    docs: {
      description:
        "require every `uses:` to be a local path or pinned by full SHA with " +
        "its tag in a comment",
      recommended: false,
      url: "https://github.com/jjloneman/jj-kit/tree/main/packages/eslint-plugin#pinned-uses",
    },

    /*
     * The rule reads YAML nodes, so ESLint refuses to run it on another
     * language's files with a config error naming the rule.
     *
     * - eslint-plugin-yml's flat configs set this language for `.yml` and
     *   `.yaml` files.
     */
    languages: ["yml/yaml"],
    messages: {
      alias:
        "This `uses:` is an alias, which the rule can't follow to its " +
        "anchor. Write the value here, `uses: <action>@<sha> # vX.Y.Z`.",
      empty:
        "This `uses:` is empty. Write `uses: <action>@<sha> # vX.Y.Z`, the " +
        "SHA its tag points to.",
      sha:
        "`{{ uses }}` isn't pinned by full commit SHA. Write " +
        "`uses: <action>@<sha> # vX.Y.Z`, the SHA its tag points to.",
      tag:
        "`{{ uses }}` needs its exact tag in a comment on the same line, " +
        "`# vX.Y.Z`, for Renovate to update it.",
    },
    schema: [],
    type: "problem",
  },
};
