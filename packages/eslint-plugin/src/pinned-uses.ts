import { type KitRule, ruleDocsUrl } from "./kit-rule.ts";
import { isNode, keyOf, unwrapMeta, type YamlNode } from "./yaml-node.ts";

/** A container image pinned by its `sha256` digest. */
const DOCKER_PIN = /^docker:\/\/[^\s@]+@sha256:[0-9a-f]{64}$/u;

/** An image or a local path, in any form, which no lockfile pins by tag. */
const IMAGE_OR_LOCAL = /^(?:docker:\/\/|[.$]\/)/u;

/**
 * One segment of a local path or a SHA pin's `<owner>/<repo>[/<path>]`, in
 * `\w`, `.` or `-`, but not `.` or `..` alone, which could climb out of it.
 */
const SEGMENT = String.raw`(?!\.\.?(?:[/@]|$))[\w.-]+`;

/** An action's `<owner>/<repo>[/<path>]`, with no `.` or `..` segment. */
const ACTION = String.raw`${SEGMENT}\/${SEGMENT}(?:\/${SEGMENT})*`;

/**
 * A path inside the repo, with no `.` or `..` segment: `./<path>`, read from
 * the checkout, such as `./.github/workflows/ci.yml`, or `$/<path>`, which the
 * runner reads from the running commit, such as `$/actions/setup`.
 */
const LOCAL_PATH = new RegExp(
  String.raw`^[.$]\/${SEGMENT}(?:\/${SEGMENT})*$`,
  "u"
);

/**
 * `<owner>/<repo>[/<path>]@<sha>`, pinned by a full 40-character SHA, with no
 * `.` or `..` segment, which would climb out of the action's repo.
 */
const SHA_PIN = new RegExp(String.raw`^${ACTION}@[0-9a-f]{40}$`, "u");

/**
 * `<owner>/<repo>[/<path>]@<tag>`, by an exact `vX.Y.Z` tag, or one with a
 * prefix, such as `verify/v0.5.1`, which a lockfile pins to its commit.
 */
const TAG_PIN = new RegExp(
  String.raw`^${ACTION}@(?:${SEGMENT}\/)?v\d+\.\d+\.\d+$`,
  "u"
);

/**
 * A reusable workflow's path, `<owner>/<repo>/.github/workflows/<file>`,
 * which a workflow lockfile doesn't pin, so it keeps its SHA.
 */
const REUSABLE_WORKFLOW = /\/\.github\/workflows\/[^/@]+@/u;

/**
 * What follows a SHA pin up to the end of its line: its exact tag, which
 * Renovate reads; sticky, so it tests from the pin's end without copying the
 * rest of the file.
 */
const TAG_COMMENT = /[ \t]+# v\d+\.\d+\.\d+(?:\r?\n|$)/uy;

/**
 * One of jj-kit's own actions, `jjloneman/jj-kit/actions/<name>@`, with the
 * action's name captured, in the characters the kit's Renovate preset reads.
 */
const KIT_ACTION = /^jjloneman\/jj-kit\/actions\/(?<name>[\w-]+)@/u;

/**
 * What follows a kit action's SHA pin up to the end of its line: the action's
 * own `<name>@<x.y.z>` tag, with the name captured, which the kit's Renovate
 * preset reads; sticky, as `TAG_COMMENT` is.
 */
const KIT_TAG_COMMENT = /[ \t]+# (?<name>[\w-]+)@\d+\.\d+\.\d+(?:\r?\n|$)/uy;

/** The rule's options. */
type Options = {
  /**
   * Whether a workflow lockfile, `.github/workflows/actions.lock`, pins the
   * linted files' actions, so an exact tag passes as well as a SHA pin;
   * `false` by default.
   */
  lockfile: boolean;
};

/** The options a repo leaves out, which ESLint merges into its own. */
const DEFAULT_OPTIONS: Options = { lockfile: false };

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

/**
 * Tells whether a kit action's SHA pin is followed by its own tag, such as
 * `# setup@1.2.3` after `jjloneman/jj-kit/actions/setup@<sha>`.
 *
 * @returns whether the comment names the action in the pin's path.
 */
function hasKitTag({
  end,
  name,
  text,
}: {
  /** Where the pin's value ends in the file. */
  end: number;

  /** The action's name, from the pin's path. */
  name: string;

  /** The file's text. */
  text: string;
}): boolean {
  KIT_TAG_COMMENT.lastIndex = end;

  return KIT_TAG_COMMENT.exec(text)?.groups?.name === name;
}

/**
 * Tells whether a `YAMLPair` node is `uses:`, read through any anchor or tag
 * on the key, with a value of any kind or none.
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
    keyOf(pair.key) === "uses" &&
    (pair.value === null || isNode(pair.value))
  );
}

/**
 * Reports a `uses:` that an upstream could move: one that's neither a local
 * path, a digest-pinned image nor a full-SHA pin with its `# vX.Y.Z` tag on the
 * same line.
 *
 * - One of jj-kit's own actions, `jjloneman/jj-kit/actions/<name>@<sha>`,
 *   passes with its own `# <name>@<x.y.z>` tag instead, the form the kit's
 *   Renovate preset reads, as long as the name is the path's.
 *
 * - With `lockfile`, an exact tag passes too, since the lockfile pins it, but
 *   not a reusable workflow's, which a lockfile doesn't pin.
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
    // ESLint merges `meta.defaultOptions` into the options a repo sets.
    const [{ lockfile }] = context.options as [Options];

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

        if (lockfile && TAG_PIN.test(uses) && !REUSABLE_WORKFLOW.test(uses)) {
          return;
        }

        // A kit action's own message, so none asks for a `# vX.Y.Z` tag the
        // kit doesn't have.
        const kitName = KIT_ACTION.exec(uses)?.groups?.name;

        if (!SHA_PIN.test(uses)) {
          const unpinned =
            lockfile && !IMAGE_OR_LOCAL.test(uses) ? "locked" : "sha";

          context.report({
            data: { uses },
            loc: value.loc,
            messageId: kitName === undefined ? unpinned : "kit",
          });

          return;
        }

        const end = value.range[1];
        const text = context.sourceCode.text;

        TAG_COMMENT.lastIndex = end;

        if (TAG_COMMENT.test(text)) {
          return;
        }

        if (kitName === undefined) {
          context.report({ data: { uses }, loc: value.loc, messageId: "tag" });
        } else if (!hasKitTag({ end, name: kitName, text })) {
          context.report({ data: { uses }, loc: value.loc, messageId: "kit" });
        }
      },
    };
  },
  meta: {
    defaultOptions: [DEFAULT_OPTIONS],
    docs: {
      description:
        "require every `uses:` to be a local path or pinned by full SHA with " +
        "its tag in a comment, or by an exact tag a workflow lockfile pins",
      recommended: false,
      url: ruleDocsUrl("pinned-uses"),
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
      kit:
        "`{{ uses }}` is one of jj-kit's own actions. Write " +
        "`uses: jjloneman/jj-kit/actions/<name>@<sha> # <name>@<x.y.z>`, " +
        "the SHA of the action's own `<name>@<x.y.z>` tag, for the kit's " +
        "Renovate preset to update it.",
      locked:
        "`{{ uses }}` isn't pinned by an exact tag the lockfile can pin, or " +
        "by full commit SHA. Write `uses: <action>@vX.Y.Z`, or " +
        "`<action>@<sha> # vX.Y.Z` for a reusable workflow, which the " +
        "lockfile doesn't pin.",
      sha:
        "`{{ uses }}` isn't pinned by full commit SHA. Write " +
        "`uses: <action>@<sha> # vX.Y.Z`, the SHA its tag points to.",
      tag:
        "`{{ uses }}` needs its exact tag in a comment on the same line, " +
        "`# vX.Y.Z`, for Renovate to update it.",
    },
    schema: [
      {
        additionalProperties: false,
        properties: { lockfile: { type: "boolean" } },
        type: "object",
      },
    ],
    type: "problem",
  },
};
