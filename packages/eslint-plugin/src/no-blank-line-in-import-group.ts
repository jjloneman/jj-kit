import type { Rule } from "eslint";

import { createRequire } from "node:module";

import { type KitRule, ruleDocsUrl } from "./kit-rule.ts";

/**
 * A report from the inner `sort-imports`, which always names a message and
 * the pair's second import.
 */
type InnerReport = {
  /** The report's message ID, such as `extraSpacingBetweenImports`. */
  messageId: string;

  /** The import the report is on, the second of its pair. */
  node: Rule.Node;
};

/** What the rule reads of `sort-imports`, with the `meta` it always sets. */
type SortImports = {
  /** Builds the rule's listeners for one file. */
  create: Rule.RuleModule["create"];

  /** The rule's metadata. */
  meta: {
    /** The rule's messages, keyed by ID. */
    messages: Record<string, string>;

    /** The rule's options schema, which the kit rule reuses. */
    schema: Rule.RuleMetaData["schema"];
  };
};

/** The options `perfectionist/sort-imports` takes, as a repo writes them. */
type SortImportsOptions = Record<string, unknown>;

/**
 * The ID of `sort-imports`' report of a blank line too many between two
 * imports, the one report the rule keeps.
 */
export const EXTRA_SPACING = "extraSpacingBetweenImports";

/**
 * The `require` that `sortImports` loads eslint-plugin-perfectionist with, the
 * first time ESLint reads the rule rather than when the plugin loads.
 *
 * - It's an optional peer, so a repo that uses only the plugin's other rules
 *   needn't install it.
 *
 * - `create` is synchronous, so it can't `await import()`; Node 26 loads
 *   perfectionist's ESM build through `require`.
 */
const REQUIRE = createRequire(import.meta.url);

/**
 * Finds perfectionist's `sort-imports`, whose grouping the rule reuses.
 *
 * @returns the rule.
 */
export function sortImports(): SortImports {
  const { rules } = REQUIRE("eslint-plugin-perfectionist") as {
    /** The plugin's rules, keyed by name. */
    rules: Record<"sort-imports", SortImports>;
  };

  return rules["sort-imports"];
}

/**
 * The repo's global `newlinesInside`, with `"newlinesBetween"` read as
 * perfectionist reads it: `"ignore"` when `newlinesBetween` is, else a number
 * `sort-imports` checks.
 *
 * @returns the global spacing.
 */
function globalSpacing({
  options,
  settings,
}: {
  /** The options the repo gave the rule. */
  options: SortImportsOptions;

  /** The config's shared `settings`. */
  settings: Rule.RuleContext["settings"];
}): unknown {
  const spacing = resolveOption({ key: "newlinesInside", options, settings });

  return spacing === "newlinesBetween" &&
    resolveOption({ key: "newlinesBetween", options, settings }) === "ignore"
    ? "ignore"
    : spacing;
}

/**
 * Builds the options the inner `sort-imports` runs with: the rule's own, with
 * every blank line counted inside each group whose spacing the repo set to
 * `"ignore"`, and none between groups.
 *
 * - Every other group's `newlinesInside`, global or its own, a number or
 *   perfectionist's default `0`, is checked by `sort-imports` itself, so the
 *   inner run ignores it rather than report it twice or fight it.
 *
 * @returns the inner run's options.
 */
function innerOptions({
  options,
  settings,
}: {
  /** The options the repo gave the rule. */
  options: SortImportsOptions;

  /** The config's shared `settings`. */
  settings: Rule.RuleContext["settings"];
}): SortImportsOptions {
  const { customGroups, groups } = options;

  return {
    ...options,
    ...(Array.isArray(customGroups)
      ? { customGroups: customGroups.map(withInnerSpacing) }
      : {}),
    ...(Array.isArray(groups)
      ? {
          groups: groups
            .filter((group) => !isSpacingSeparator(group))
            .map(withInnerSpacing),
        }
      : {}),
    newlinesBetween: "ignore",
    newlinesInside: innerSpacing(globalSpacing({ options, settings })),
  };
}

/**
 * The inner run's `newlinesInside` for a level the repo set to `spacing`.
 *
 * @param spacing - the repo's `newlinesInside` there, if any.
 * @returns `0`, counting every blank line, where the repo set `"ignore"`, and
 *   `"ignore"` elsewhere.
 */
function innerSpacing(spacing: unknown): "ignore" | 0 {
  return spacing === "ignore" ? 0 : "ignore";
}

/**
 * Tells whether a blank line is a partition boundary by design, through
 * `partitionByNewLine` in the options or, as perfectionist also reads it, in
 * `settings.perfectionist`.
 *
 * @returns whether the rule has nothing to check.
 */
function isPartitionedByNewLine({
  options,
  settings,
}: {
  /** The options the repo gave the rule. */
  options: SortImportsOptions;

  /** The config's shared `settings`. */
  settings: Rule.RuleContext["settings"];
}): boolean {
  return Boolean(
    resolveOption({ key: "partitionByNewLine", options, settings })
  );
}

/**
 * Tells whether a `groups` entry only sets the spacing between two groups,
 * such as `{ newlinesBetween: 2 }`, as perfectionist's own
 * `isNewlinesBetweenOption` tells it.
 *
 * @param group - one entry of `groups`.
 * @returns whether it's a spacing separator.
 */
function isSpacingSeparator(group: unknown): boolean {
  return (
    typeof group === "object" && group !== null && "newlinesBetween" in group
  );
}

/**
 * Reports each run of blank lines above `right`, back to the import before
 * it, whose next line starts no comment.
 */
function reportBlankRuns({
  context,
  right,
}: {
  /** The rule's own context, which reports. */
  context: Rule.RuleContext;

  /** The second import of a pair perfectionist found too far apart. */
  right: Rule.Node;
}): void {
  const { sourceCode } = context;

  const comments = sourceCode
    .getCommentsBefore(right)
    .map((comment) => sourceCode.getLoc(comment));

  const rightStart = sourceCode.getLoc(right).start.line;

  // The lines a comment starts on, above `right`'s own: a block comment
  // before the import on its line stands under no blank line.
  const commentStarts = new Set(
    comments.map(({ start }) => start.line).filter((line) => line < rightStart)
  );

  /*
   * The line the import before `right` ends on, which always exists, since
   * perfectionist reports a pair; `Math.max` reads it off the one-token list
   * with no branch for the empty one.
   */
  const leftEnd = Math.max(
    0,
    ...sourceCode
      .getTokensBefore(right, { count: 1 })
      .map(({ loc }) => loc.end.line)
  );

  let runStart: null | number = null;

  /**
   * Tells whether a line is blank.
   *
   * - A line inside a block comment, after its first, is the comment's text,
   *   so an empty one there is never a blank line to delete.
   *
   * @param line - the line's number.
   * @returns whether it is.
   */
  function isBlank(line: number): boolean {
    return (
      sourceCode.lines[line - 1]?.trim() === "" &&
      !comments.some(({ end, start }) => line > start.line && line <= end.line)
    );
  }

  for (let line = leftEnd + 1; line <= rightStart; line += 1) {
    if (line < rightStart && isBlank(line)) {
      runStart ??= line;
      continue;
    }

    if (runStart !== null && !commentStarts.has(line)) {
      const start = { column: 0, line: runStart };
      const end = { column: 0, line };

      const range: [number, number] = [
        sourceCode.getIndexFromLoc(start),
        sourceCode.getIndexFromLoc(end),
      ];

      context.report({
        fix: (fixer) => fixer.removeRange(range),
        loc: { end, start },
        messageId: "blankLine",
      });
    }

    runStart = null;
  }
}

/**
 * Reads one of the repo's `sort-imports` options, falling back to
 * `settings.perfectionist`, as perfectionist does.
 *
 * @returns the option, if set either way.
 */
function resolveOption({
  key,
  options,
  settings,
}: {
  /** The option's name, such as `newlinesInside`. */
  key: string;

  /** The options the repo gave the rule. */
  options: SortImportsOptions;

  /** The config's shared `settings`. */
  settings: Rule.RuleContext["settings"];
}): unknown {
  const shared: unknown = settings.perfectionist;

  return (
    options[key] ??
    (typeof shared === "object" && shared !== null
      ? (Reflect.get(shared, key) as unknown)
      : undefined)
  );
}

/**
 * Maps a group's own `newlinesInside`, if it has one, to the inner run's.
 *
 * @param group - one entry of `groups` or `customGroups`.
 * @returns the entry, with its spacing mapped.
 */
function withInnerSpacing(group: unknown): unknown {
  return typeof group === "object" &&
    group !== null &&
    "newlinesInside" in group
    ? { ...group, newlinesInside: innerSpacing(group.newlinesInside) }
    : group;
}

/**
 * Reports a blank line between two imports of one `perfectionist/sort-imports`
 * group whose `newlinesInside` is `"ignore"`, unless a comment follows it, and
 * deletes it.
 *
 * - It runs perfectionist's own `sort-imports` inside it, counting blank lines
 *   only in those groups, and keeps only its extra-spacing reports, so it
 *   groups imports exactly as perfectionist does without restating its
 *   groups.
 *
 * - perfectionist's own fix rewrites every import at once, blank line above a
 *   comment included, so the rule drops it and deletes only the blank lines it
 *   reports.
 */
export const NO_BLANK_LINE_IN_IMPORT_GROUP: KitRule = {
  /**
   * Runs `sort-imports` with the inner options, reporting through the rule.
   *
   * @param context - the rule's context, from ESLint.
   * @returns the inner rule's listeners.
   */
  create(context: Rule.RuleContext): Rule.RuleListener {
    const options = (context.options[0] ?? {}) as SortImportsOptions;

    if (isPartitionedByNewLine({ options, settings: context.settings })) {
      return {};
    }

    /*
     * ESLint freezes the context, so the inner rule gets one that inherits
     * from it with only `options` and `report` replaced.
     */
    const inner = Object.create(context, {
      options: {
        value: [innerOptions({ options, settings: context.settings })],
      },
      report: {
        value: ({ messageId, node }: InnerReport): void => {
          if (messageId === EXTRA_SPACING) {
            reportBlankRuns({ context, right: node });
          }
        },
      },
    }) as Rule.RuleContext;

    return sortImports().create(inner);
  },
  meta: {
    docs: {
      description:
        "Report a blank line inside an import group with no comment under it.",
      recommended: false,
      url: ruleDocsUrl("no-blank-line-in-import-group"),
    },
    fixable: "whitespace",

    // It reads JavaScript's comments and tokens, so ESLint refuses it, naming
    // the rule, on a file another language plugin parses.
    languages: ["js/js"],
    messages: {
      blankLine:
        "Blank line inside an import group, with no comment under it; delete it.",
    },

    /**
     * Takes `sort-imports`' own schema, so a repo passes both rules one
     * object.
     *
     * - Without perfectionist it's `false`, no validation, so a tool that
     *   reads every rule's meta, such as a config inspector, still loads the
     *   plugin; turning the rule on then fails in `create`, naming the
     *   package.
     *
     * @returns the schema.
     */
    get schema(): Rule.RuleMetaData["schema"] {
      try {
        return sortImports().meta.schema;
      } catch {
        return false;
      }
    },
    type: "layout",
  },
};
