import { type KitRule, ruleDocsUrl } from "./kit-rule.ts";
import {
  isNode,
  keyOf,
  unwrapMeta,
  type YamlAnchor,
  type YamlNode,
} from "./yaml-node.ts";

/**
 * A fully-qualified emoji at the start of a string, a whole sequence such as a
 * keycap, a flag or a ZWJ sequence, from Unicode's `RGI_Emoji` set.
 *
 * - A symbol with a text default, such as `☁`, counts only with U+FE0F after
 *   it, as `☁️`, since without it many platforms draw it as plain text.
 */
const LEADING_EMOJI = /^\p{RGI_Emoji}/v;

/**
 * Tells whether a `name` pair's path is a job's, `jobs.<id>.name`, or a
 * step's, `jobs.<id>.steps[<n>].name` or `runs.steps[<n>].name`.
 *
 * - A job id is any key, since YAML reads one such as `true:` or `null:` as a
 *   boolean or null, while GitHub reads it as a name; only a `jobs` list's
 *   index, a number, isn't one.
 *
 * @param path - the pair's path from the root.
 * @returns whether the rule checks it.
 */
function isJobOrStepName(path: readonly unknown[]): boolean {
  if (path[0] === "jobs") {
    const inJob = path.slice(2);

    return (
      typeof path[1] !== "number" && (inJob.length === 1 || isStepName(inJob))
    );
  }

  return path[0] === "runs" && isStepName(path.slice(1));
}

/**
 * Tells whether a path below a job, or below a composite action's `runs`, is
 * a step's `name`: `steps`, then an index, then `name`.
 *
 * @param path - the path below the job or `runs`.
 * @returns whether it is.
 */
function isStepName(path: readonly unknown[]): boolean {
  return (
    path.length === 3 &&
    path[0] === "steps" &&
    typeof path[1] === "number" &&
    path[2] === "name"
  );
}

/**
 * Builds the path from a document's root to a node: each pair's key, read
 * through any tag or anchor, or an alias key's anchor, and each list item's
 * index, such as `["jobs", "test", "steps", 0, "name"]`.
 *
 * - A key that isn't a scalar, or is empty, is `undefined` in the path, and
 *   a number key is its text, such as `"5"`, so only a list's index is a
 *   number.
 *
 * @returns the path, root first.
 */
function keyPath({
  anchors,
  node,
}: {
  /** Each anchor in the file so far, in source order. */
  anchors: readonly YamlAnchor[];

  /** The node, a pair for this rule. */
  node: YamlNode;
}): unknown[] {
  const ancestors: YamlNode[] = [];

  for (let current: unknown = node; isNode(current); current = current.parent) {
    ancestors.push(current);
  }

  ancestors.reverse();

  return ancestors.flatMap((ancestor, index) => {
    if (ancestor.type === "YAMLPair" && "key" in ancestor) {
      const key = keyOf({ anchors, key: ancestor.key });

      // A number key, such as `5:`, is read as its text, not a list's index.
      return [typeof key === "number" ? String(key) : key];
    }

    if (
      ancestor.type === "YAMLSequence" &&
      "entries" in ancestor &&
      Array.isArray(ancestor.entries)
    ) {
      return [ancestor.entries.indexOf(ancestors[index + 1])];
    }

    return [];
  });
}

/**
 * Reports a job's or a named step's `name` that doesn't open with an emoji,
 * in a workflow's `jobs` or a composite action's `runs.steps`.
 *
 * - A `name` anywhere else, such as an action's input under `with:`, a
 *   workflow's or an issue form's own, or one in a matrix, is left alone.
 *
 * - A number or a boolean is reported, quoted as written; an empty, blank or
 *   null `name` counts as no name, and an alias value is reported, since the
 *   rule can't follow it to its anchor.
 *
 * - An alias key, such as `*n : build`, is read as the key its anchor marks,
 *   as GitHub reads it, so a `name` written that way is checked too; an
 *   anchor in an earlier document counts, as `pinned-uses` reads one.
 *
 * - A `name` a merge key, `<<: *defaults`, brings in is invisible to it.
 *
 * - Not fixable: the rule can't pick the emoji.
 *
 * - Left out of `recommended`, which a repo extends for its JavaScript and
 *   TypeScript files; a repo turns it on for its GitHub YAML.
 */
export const EMOJI_JOB_STEP_NAMES: KitRule = {
  /**
   * Builds the rule's listeners for one linted file.
   *
   * @param context - the rule context for the file being linted.
   * @returns the listeners, keyed by the AST node they visit.
   */
  create(context) {
    // Each anchor seen so far in the file, in source order, for alias keys.
    const anchors: YamlAnchor[] = [];

    return {
      /**
       * Records an anchor, such as `&n`, so a later alias key reads the key
       * it marks; ESLint visits nodes in source order.
       *
       * @param anchor - a YAML anchor node.
       */
      YAMLAnchor(anchor: YamlAnchor) {
        anchors.push(anchor);
      },

      /**
       * Checks one `key: value` pair, when it's a job's or a step's `name`.
       *
       * @param pair - a YAML pair node.
       */
      YAMLPair(pair: unknown) {
        if (
          !isNode(pair) ||
          !("key" in pair) ||
          keyOf({ anchors, key: pair.key }) !== "name" ||
          !isJobOrStepName(keyPath({ anchors, node: pair }))
        ) {
          return;
        }

        const value = isNode(pair.value) ? unwrapMeta(pair.value) : null;

        if (value?.type === "YAMLAlias") {
          context.report({ loc: value.loc, messageId: "alias" });

          return;
        }

        if (value?.type !== "YAMLScalar" || value.value === null) {
          return;
        }

        // A number or a boolean is quoted as written, such as `0x1F` or `.inf`,
        // not as its parsed value.
        const name =
          typeof value.value === "string"
            ? value.value
            : context.sourceCode.text.slice(...value.range);

        if (name.trim() !== "" && !LEADING_EMOJI.test(name)) {
          context.report({
            data: { name },
            loc: value.loc,
            messageId: "emoji",
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description:
        "require every GitHub Actions job's and named step's `name` to open " +
        "with an emoji",
      recommended: false,
      url: ruleDocsUrl("emoji-job-step-names"),
    },

    /*
     * The rule reads YAML nodes, so ESLint refuses to run it on another
     * language's files with a config error naming the rule.
     */
    languages: ["yml/yaml"],
    messages: {
      alias:
        "This `name` is an alias, which the rule can't follow to its anchor. " +
        "Write the name here, opening with an emoji.",
      emoji:
        "`{{ name }}` doesn't open with an emoji. Open it with one, such as " +
        "`🧪 Tests`; a symbol such as `☁` needs U+FE0F after it to count.",
    },
    schema: [],
    type: "suggestion",
  },
};
