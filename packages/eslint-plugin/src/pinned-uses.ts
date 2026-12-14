import { type KitRule, ruleDocsUrl } from "./kit-rule.ts";
import {
  isAlias,
  isNode,
  keyOf,
  unwrapMeta,
  type YamlAnchor,
  type YamlNode,
} from "./yaml-node.ts";

/**
 * A container image pinned by its `sha256` digest, its reference captured;
 * one starting with `:` has an empty name, which Renovate skips.
 */
const DOCKER_PIN =
  /^docker:\/\/(?<reference>[^\s:@][^\s@]*)@sha256:[0-9a-f]{64}$/u;

/**
 * An image's name and tag, as Renovate's `splitImageParts` reads them: the
 * tag is what follows the last `:`, unless a `/` comes after it, as in a
 * registry's port, `localhost:5000/<name>`.
 */
const IMAGE_TAG = /^(?<name>.*):(?<tag>[^/:]*)$/u;

/**
 * An image name the kit's Renovate preset turns the github-actions manager off
 * for, `jjloneman/jj-kit` or a path under it, in any case, as its
 * `matchPackageNames` globs match the name before the tag.
 */
const KIT_IMAGE = /^jjloneman\/jj-kit(?:\/.+)?$/iu;

/**
 * The tag Renovate's Docker datasource looks a digest up by when an image has
 * none, so a digest under it follows whatever `latest` becomes.
 */
const LATEST_TAG = "latest";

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
 * Renovate's github-actions manager reads once it finds ` #`, so a space comes
 * right before the `#`; sticky, so it tests from the pin's end without copying
 * the rest of the file.
 */
const TAG_COMMENT = /[ \t]* # v\d+\.\d+\.\d+(?:\r?\n|$)/uy;

/**
 * What may follow an exact tag a lockfile pins, or an image's digest, up to
 * the end of its line: spaces or tabs, then nothing or a comment the
 * github-actions manager finds at ` #`, since it reads anything else as part
 * of the tag or digest; sticky, as `TAG_COMMENT` is.
 */
const PIN_LINE_END = /[ \t]*(?: #[^\r\n]*)?(?:\r?\n|$)/uy;

/**
 * A `uses:` line's start as the github-actions manager matches it: indented,
 * at most one `- ` before an unquoted `uses` key with no tag or anchor, and
 * spaces or tabs around its colon, which stand for the manager's `\s` on one
 * line.
 */
const MANAGER_KEY = String.raw`^[ \t]+(?:-[ \t]+)?uses[ \t]*:[ \t]*`;

/**
 * A value as the manager unquotes it: bare or in matching quotes, with no
 * escape decoded, so the captured value is compared with the parsed one.
 */
const MANAGER_VALUE = String.raw`(?<quote>["']?)(?<value>[^\s"']+)\k<quote>$`;

/**
 * The source text from the start of a `uses:` key's line to its value's end,
 * as Renovate's github-actions manager reads it, one line at a time.
 */
const MANAGER_LINE = new RegExp(`${MANAGER_KEY}${MANAGER_VALUE}`, "u");

/**
 * Any path in jj-kit's own repo, `jjloneman/jj-kit` then `/` or `@`, in any
 * case: the kit's Renovate preset turns the built-in manager off for each,
 * since Renovate matches package names case-insensitively.
 */
const KIT_REPO = /^jjloneman\/jj-kit[/@]/iu;

/**
 * A kit action's path, `actions/<name>`, with its name captured, in
 * lowercase, as the kit's tags are, since the preset looks up `<name>@` tags
 * case-sensitively, and in the characters it reads.
 */
const KIT_ACTION = String.raw`actions\/(?<name>[\d_a-z-]+)`;

/**
 * A kit reusable workflow's path, `.github/workflows/<name>.yml`, with its
 * name captured as `KIT_ACTION`'s is, so `.yaml`, a nested path or a `.` in
 * the name never matches.
 */
const KIT_WORKFLOW = String.raw`\.github\/workflows\/(?<name>[\d_a-z-]+)\.yml`;

/**
 * One of jj-kit's own actions or reusable workflows, up to the `@`, with its
 * name captured; both alternatives name the group, which ES2025 allows.
 */
const KIT_PATH = new RegExp(
  String.raw`^jjloneman\/jj-kit\/(?:${KIT_ACTION}|${KIT_WORKFLOW})@`,
  "u"
);

/** The `uses` key as the kit's Renovate preset matches it, unquoted. */
const USES_KEY = "uses";

/**
 * The source text from a kit pin's `uses` key to its value's end, as the kit's
 * Renovate preset matches it: on one line, the value bare or in matching
 * quotes, with no tag or anchor before it; the value is compared apart, so an
 * escape in a quoted one doesn't match.
 */
const PLAIN_KIT_PIN = new RegExp(String.raw`^uses:[ \t]*${MANAGER_VALUE}`, "u");

/**
 * What follows a kit pin's SHA up to the end of its line: the action's or
 * workflow's own `<name>@<x.y.z>` tag, with the name captured, which the kit's
 * Renovate preset reads; sticky, as `TAG_COMMENT` is.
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

/** A pair ESLint visited, with what the rule needs to read its key. */
type PairCheck = {
  /** Each anchor in the file so far, in source order. */
  anchors: readonly YamlAnchor[];

  /** The pair node. */
  pair: unknown;
};

/** A `uses: <value>` pair with a value of any kind. */
type UsesPair = {
  /**
   * The pair's `uses` key, which may carry an anchor or a tag, or an alias
   * whose anchor marks `uses`.
   */
  key: YamlNode;

  /** The node that holds the pair, such as its mapping. */
  parent: unknown;

  /**
   * The pair's value: a scalar such as `actions/checkout@<sha>`, one wrapped
   * in a tag or an anchor, an alias, or a mapping or sequence; `null` when
   * it's empty.
   */
  value: null | YamlNode;
};

/**
 * Names why Renovate reads a digest-pinned image but never moves it on
 * purpose, as its github-actions manager hands the reference to the
 * Dockerfile manager's `getDep`.
 *
 * - A `$` anywhere: `getDep` skips it as `contains-variable`, unless a
 *   consumer's `registryAliases` entry names that variable.
 *
 * - The checks run in this order, so an image that trips two gets the first.
 *
 * - A name the kit's preset turns the manager off for.
 *
 * - No tag, an empty one or `latest`: the digest follows `latest`, so a
 *   digest-only update can move a major version.
 *
 * @param reference - the image's reference, between `docker://` and `@`.
 * @returns the message to report, or `undefined` when Renovate updates it.
 */
function imageProblem(
  reference: string
): "imageKit" | "imageTag" | "imageVariable" | undefined {
  if (reference.includes("$")) {
    return "imageVariable";
  }

  const parts = IMAGE_TAG.exec(reference)?.groups;
  const name = parts?.name ?? reference;
  const tag = parts?.tag ?? "";

  if (KIT_IMAGE.test(name)) {
    return "imageKit";
  }

  return tag === "" || tag === LATEST_TAG ? "imageTag" : undefined;
}

/**
 * Tells whether a node sits inside a pair's key, such as the `uses:` in
 * `? uses: <pin>`, by walking up to the document: a pair's child that isn't
 * its value is its key.
 *
 * @param node - the node to check, such as a `uses:` pair.
 * @returns whether any pair above it holds it in its key.
 */
function isInKey(node: { parent: unknown }): boolean {
  let child: unknown = node;
  let parent = node.parent;

  while (isNode(parent)) {
    if (parent.type === "YAMLPair" && parent.value !== child) {
      return true;
    }

    child = parent;
    parent = parent.parent;
  }

  return false;
}

/**
 * Tells whether a path in jj-kit's repo is pinned in the one form the kit's
 * Renovate preset updates, such as
 * `uses: jjloneman/jj-kit/actions/setup@<sha> # setup@1.2.3`, or
 * `uses: jjloneman/jj-kit/.github/workflows/scorecard.yml@<sha>` with
 * `# scorecard@1.2.3` after it.
 *
 * - The value is a kit action's or reusable workflow's full SHA, in the
 *   preset's case.
 *
 * - It's written plainly on the `uses:` line, as `PLAIN_KIT_PIN` reads it,
 *   from the key's last four characters, so a quoted key doesn't match but a
 *   tag or an anchor on the key, which the preset's match skips over, does.
 *
 * - It's followed by the action's or workflow's own tag, whose name is the
 *   path's.
 *
 * @returns whether the preset updates the pin.
 */
function isKitPin({
  key,
  text,
  uses,
  value,
}: {
  /** The pair's key node, which ends where its own scalar does. */
  key: YamlNode;

  /** The file's text. */
  text: string;

  /** The pair's value, as parsed. */
  uses: string;

  /**
   * The pair's value node, under any tag or anchor, which ends where the
   * whole value does.
   */
  value: YamlNode;
}): boolean {
  const name = KIT_PATH.exec(uses)?.groups?.name;

  if (name === undefined || !SHA_PIN.test(uses)) {
    return false;
  }

  const written = text.slice(key.range[1] - USES_KEY.length, value.range[1]);

  if (PLAIN_KIT_PIN.exec(written)?.groups?.value !== uses) {
    return false;
  }

  KIT_TAG_COMMENT.lastIndex = value.range[1];

  return KIT_TAG_COMMENT.exec(text)?.groups?.name === name;
}

/**
 * Tells whether a third-party pin or an image is written as Renovate's
 * github-actions manager reads it: on the `uses:` key's own line, as
 * `MANAGER_LINE` matches it from the line's start, so a quoted, tagged or
 * anchored key, a tag, anchor or escape on the value, a flow mapping's `{`, an
 * explicit key, a value on the next line and a key at the line's start all
 * fail.
 *
 * - The line starts after the last `\n` before the key, never at the key's
 *   `loc.line`, since ESLint also breaks lines at U+2028, and the manager
 *   doesn't.
 *
 * @returns whether the manager reads the pin.
 */
function isManagerPin({
  key,
  text,
  uses,
  value,
}: {
  /** The pair's key node, which starts where any tag or anchor on it does. */
  key: YamlNode;

  /** The file's text. */
  text: string;

  /** The pair's value, as parsed. */
  uses: string;

  /** The pair's value node, which ends where the whole value does. */
  value: YamlNode;
}): boolean {
  const lineStart = text.lastIndexOf("\n", key.range[0] - 1) + 1;
  const written = text.slice(lineStart, value.range[1]);

  return MANAGER_LINE.exec(written)?.groups?.value === uses;
}

/**
 * Tells whether a `YAMLPair` node is `uses:`, read through any anchor or tag
 * on the key, or through an alias key to its anchor, with a value of any kind
 * or none.
 *
 * @param check - the pair ESLint visited, with the anchors seen before it.
 * @returns whether the rule checks it.
 */
function isUsesPair(check: PairCheck): check is { pair: UsesPair } & PairCheck {
  const { anchors, pair } = check;

  return (
    typeof pair === "object" &&
    pair !== null &&
    "key" in pair &&
    "value" in pair &&
    keyOf({ anchors, key: pair.key }) === "uses" &&
    (pair.value === null || isNode(pair.value))
  );
}

/**
 * Reports a `uses:` that an upstream could move: one that's neither a local
 * path, a digest-pinned image nor a full-SHA pin with its `# vX.Y.Z` tag on the
 * same line.
 *
 * - A third-party pin passes only as Renovate's github-actions manager reads
 *   it, one line at a time: on an indented, unquoted `uses:` key's line, the
 *   value bare or quoted, with no tag, anchor or escape, and a space right
 *   before the tag's `#`, since a pin in any other form never moves.
 *
 * - A digest-pinned image passes only on that line too, with nothing after it
 *   but a ` #` comment, with or without `lockfile`, since the manager reads
 *   its digest the same way, and only when Renovate moves it on purpose: a tag
 *   other than `latest`, no `$`, and a name outside jj-kit's own.
 *
 * - A path in jj-kit's own repo passes only in the one form the kit's
 *   Renovate preset updates: `jjloneman/jj-kit/actions/<name>@<sha>`, or a
 *   reusable workflow's `jjloneman/jj-kit/.github/workflows/<name>.yml@<sha>`,
 *   with its own `# <name>@<x.y.z>` tag, written plainly on the `uses:` line,
 *   as long as the name is the path's. The preset turns the built-in manager
 *   off for every kit path, so any other form never moves.
 *
 * - With `lockfile`, an exact tag passes too, since the lockfile pins it, but
 *   not a reusable workflow's, which a lockfile doesn't pin, nor a kit
 *   path's; it's written as the manager reads it too, with nothing after it
 *   but a ` #` comment.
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

    // Each anchor seen so far in the file, in source order, for alias keys.
    const anchors: YamlAnchor[] = [];

    return {
      /**
       * Records an anchor, such as `&u`, so a later alias key resolves to the
       * latest anchor of that name before it, as YAML reads one; ESLint
       * visits nodes in source order.
       *
       * - The list is never cleared between documents, since the YAML parser
       *   and `yq` both carry an anchor across `---`, so an alias key there
       *   is reported, as `yq`'s `explode` reads it.
       *
       * @param anchor - a YAML anchor node.
       */
      YAMLAnchor(anchor: YamlAnchor) {
        anchors.push(anchor);
      },

      /**
       * Checks one `key: value` pair, when its key is `uses`.
       *
       * - A scalar is read through any tag or anchor on it, and a number or a
       *   boolean is reported as unpinned too; a tag or anchor on a pin's
       *   value, or on a third-party pin's or an image's key, is then
       *   reported, since Renovate can't read past it; a kit pin's key may
       *   carry one, which the kit's preset reads past.
       *
       * - An alias key whose anchor marks `uses`, or a `uses:` inside a
       *   mapping key, is reported whatever its value, since Renovate never
       *   reads one, and `check-action-pins.sh` misses a `uses:` in a key and
       *   reads an alias key only by its anchor's name.
       *
       * - An image pinned by digest passes only on the `uses:` line, as a
       *   third-party pin does, with nothing after it but a ` #` comment;
       *   then its name and tag are checked, as `imageProblem` says.
       *
       * - An alias value is reported, since the rule doesn't follow it to its
       *   anchor, so an unpinned value can't hide behind one.
       *
       * - An empty value, or a bare anchor or tag, is reported, as `~` is,
       *   since GitHub can't run it.
       *
       * @param node - a YAML pair node.
       */
      YAMLPair(node: unknown) {
        const check = { anchors, pair: node };

        if (!isUsesPair(check)) {
          return;
        }

        const { pair } = check;

        if (isAlias(pair.key)) {
          context.report({ loc: pair.key.loc, messageId: "aliasKey" });

          return;
        }

        if (isInKey(pair)) {
          context.report({ loc: pair.key.loc, messageId: "inKey" });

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

        if (LOCAL_PATH.test(uses)) {
          return;
        }

        const text = context.sourceCode.text;
        const isWritten = isManagerPin({ key: pair.key, text, uses, value });

        PIN_LINE_END.lastIndex = value.range[1];

        const reference = DOCKER_PIN.exec(uses)?.groups?.reference;

        // The manager reads an image's digest through the same line as a
        // pin's, under a lockfile too, which leaves images to Renovate.
        if (reference !== undefined) {
          const messageId =
            !isWritten || !PIN_LINE_END.test(text)
              ? "managerImage"
              : imageProblem(reference);

          if (messageId !== undefined) {
            context.report({ data: { uses }, loc: value.loc, messageId });
          }

          return;
        }

        // A kit path passes in its preset's form alone, and gets its own
        // message, so none asks for a `# vX.Y.Z` tag the kit doesn't have.
        if (KIT_REPO.test(uses)) {
          if (!isKitPin({ key: pair.key, text, uses, value })) {
            context.report({
              data: { uses },
              loc: value.loc,
              messageId: "kit",
            });
          }

          return;
        }

        if (lockfile && TAG_PIN.test(uses) && !REUSABLE_WORKFLOW.test(uses)) {
          if (!isWritten || !PIN_LINE_END.test(text)) {
            context.report({
              data: { uses },
              loc: value.loc,
              messageId: "managerLocked",
            });
          }

          return;
        }

        if (!SHA_PIN.test(uses)) {
          context.report({
            data: { uses },
            loc: value.loc,
            messageId:
              lockfile && !IMAGE_OR_LOCAL.test(uses) ? "locked" : "sha",
          });

          return;
        }

        if (!isWritten) {
          context.report({
            data: { uses },
            loc: value.loc,
            messageId: "manager",
          });

          return;
        }

        TAG_COMMENT.lastIndex = value.range[1];

        if (!TAG_COMMENT.test(text)) {
          context.report({ data: { uses }, loc: value.loc, messageId: "tag" });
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
        "This `uses:` is an alias, which the rule doesn't follow to its " +
        "anchor. Write the value here, `uses: <action>@<sha> # vX.Y.Z`.",
      aliasKey:
        "This key is an alias of `uses`, which Renovate doesn't read, and " +
        "the pin check reads only by the anchor's name. Write the key as " +
        "`uses:`.",
      empty:
        "This `uses:` is empty. Write `uses: <action>@<sha> # vX.Y.Z`, the " +
        "SHA its tag points to.",
      imageKit:
        "`{{ uses }}` names a jj-kit image, which the kit's Renovate preset " +
        "turns the github-actions manager off for, so its digest never " +
        "updates. Pin another image, or name its registry, such as " +
        "`docker://ghcr.io/<image>:<tag>@sha256:<digest>`.",
      imageTag:
        "`{{ uses }}` has no tag, or `latest`, so Renovate updates its digest " +
        "to `latest`'s, which can move a major version. Write " +
        "`docker://<image>:<tag>@sha256:<digest>`, with the version the " +
        "digest belongs to, such as `alpine:3.20`.",
      imageVariable:
        "`{{ uses }}` holds a `$`, which Renovate skips as a variable unless " +
        "a `registryAliases` entry names it, so its digest may never " +
        "update. Write the image's name in full, as " +
        "`docker://<image>:<tag>@sha256:<digest>`.",
      inKey:
        "This `uses:` is inside a mapping key, which neither Renovate nor " +
        "the pin check reads. Write it as a plain `uses:` key.",
      kit:
        "`{{ uses }}` is in jj-kit's own repo. Write " +
        "`uses: jjloneman/jj-kit/actions/<name>@<sha> # <name>@<x.y.z>`, " +
        "or `jjloneman/jj-kit/.github/workflows/<name>.yml@<sha>` for a " +
        "reusable workflow, the SHA of its own `<name>@<x.y.z>` tag, with " +
        "that tag in a comment, on the `uses:` line, bare or quoted, with no " +
        "anchor, tag or escape, for the kit's Renovate preset to update it.",
      locked:
        "`{{ uses }}` isn't pinned by an exact tag the lockfile can pin, or " +
        "by full commit SHA. Write `uses: <action>@vX.Y.Z`, or " +
        "`<action>@<sha> # vX.Y.Z` for a reusable workflow, which the " +
        "lockfile doesn't pin.",
      manager:
        "`{{ uses }}` is written in a form Renovate's github-actions manager " +
        "can't read, so it never updates. Write " +
        "`uses: <action>@<sha> # vX.Y.Z` on one line, under an indented, " +
        "unquoted `uses:` key, the value bare or quoted, with no anchor, tag " +
        "or escape.",
      managerImage:
        "`{{ uses }}` is written in a form Renovate's github-actions manager " +
        "can't read, or misreads, so its digest never updates. Write " +
        "`uses: docker://<image>:<tag>@sha256:<digest>` on one line, under an " +
        "indented, unquoted `uses:` key, the value bare or quoted, with no " +
        "YAML anchor, YAML tag or escape, and nothing after it but a ` #` " +
        "comment.",
      managerLocked:
        "`{{ uses }}` is written in a form Renovate's github-actions manager " +
        "can't read, so it never updates. Write `uses: <action>@vX.Y.Z` on " +
        "one line, under an indented, unquoted `uses:` key, the value bare " +
        "or quoted, with no anchor, tag or escape, and nothing after it but " +
        "a ` #` comment.",
      sha:
        "`{{ uses }}` isn't pinned by full commit SHA. Write " +
        "`uses: <action>@<sha> # vX.Y.Z`, the SHA its tag points to.",
      tag:
        "`{{ uses }}` needs its exact tag in a comment on the same line, " +
        "` # vX.Y.Z`, with a space right before the `#`, for Renovate to " +
        "update it.",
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
