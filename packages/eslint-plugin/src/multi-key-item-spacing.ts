import type { KitRule } from "./kit-rule.ts";

import { isNode, unwrapMeta, type YamlNode } from "./yaml-node.ts";

/** A block sequence's parts the rule reads. */
type BlockSequence = {
  /** The items, each `null` when it's an empty `-`. */
  entries: unknown[];
} & YamlNode;

/**
 * Finds the last line of the comments right below an item that are indented
 * deeper than its list's `-`, so they belong to it, as a note on its last key
 * does; the blank line goes below them.
 *
 * @returns the 1-based line the blank line goes after.
 */
function fixLine({
  column,
  last,
  lines,
  next,
}: {
  /** The column of the list's `-` indicators. */
  column: number;

  /** The earlier item's last line with content. */
  last: number;

  /** The file's lines, without line endings. */
  lines: readonly string[];

  /** The later item's first line. */
  next: number;
}): number {
  let line = last;

  for (const text of lines.slice(last, next - 1)) {
    const trimmed = text.trimStart();

    if (!trimmed.startsWith("#") || text.length - trimmed.length <= column) {
      break;
    }

    line += 1;
  }

  return line;
}

/**
 * Tells whether a line between two items is blank.
 *
 * @returns whether any line strictly between `from` and `to` is blank.
 */
function hasBlankLine({
  from,
  lines,
  to,
}: {
  /** The earlier item's last line with content. */
  from: number;

  /** The file's lines, without line endings. */
  lines: readonly string[];

  /** The later item's first line. */
  to: number;
}): boolean {
  return lines.slice(from, to - 1).some((line) => line.trim() === "");
}

/**
 * Tells whether a sequence is a block one, `- a` on each line; a flow one,
 * `[a, b]`, is Prettier's to lay out.
 *
 * @param sequence - the sequence node ESLint visited.
 * @returns whether the rule checks it.
 */
function isBlockSequence(sequence: unknown): sequence is BlockSequence {
  return (
    isNode(sequence) &&
    "style" in sequence &&
    sequence.style === "block" &&
    "entries" in sequence &&
    Array.isArray(sequence.entries)
  );
}

/**
 * Tells whether an item is a mapping with more than one key, read through any
 * tag or anchor on it; an alias counts as one key, since the rule can't see
 * what it points to.
 *
 * @param item - the list item.
 * @returns whether it needs a blank line on each side.
 */
function isMultiKey(item: YamlNode): boolean {
  const node = unwrapMeta(item);

  return (
    node?.type === "YAMLMapping" &&
    "pairs" in node &&
    Array.isArray(node.pairs) &&
    node.pairs.length > 1
  );
}

/**
 * Finds the line of a node's last character that isn't whitespace.
 *
 * - A keep-chomping block scalar, `|+`, ends its `loc` past its trailing blank
 *   lines, which are part of its value, so they'd otherwise hide the line its
 *   content ends on.
 *
 * - A `loc` that ends at column 0 ends with the line break before it.
 *
 * @returns the 1-based line number.
 */
function lastContentLine({
  lines,
  node,
}: {
  /** The file's lines, without line endings. */
  lines: readonly string[];

  /** The node. */
  node: YamlNode;
}): number {
  const { end, start } = node.loc;
  const endLine = end.column === 0 ? end.line - 1 : end.line;

  return (
    start.line +
    lines
      .slice(start.line - 1, endLine)
      .findLastIndex((line) => line.trim() !== "")
  );
}

/**
 * Reports two neighboring items of a block list with no blank line between
 * them when either is a mapping with more than one key, such as a workflow
 * step with `with:`; single-key items, such as `- uses: …`, may sit together.
 *
 * - A blank line anywhere between the two counts, above or below a comment.
 *
 * - An empty item, `-` alone, has no position, so the gaps on both its sides
 *   go unchecked.
 *
 * - Fixable: it adds a line break after the earlier item and after any
 *   comment indented inside it, copying a `\r\n` ending; except right after
 *   a keep-chomping block scalar, `|+`, whose value a blank line would join,
 *   though one below a comment indented inside the item, which ends the
 *   scalar, is safe.
 *
 * - Left out of `recommended`, which a repo extends for its JavaScript and
 *   TypeScript files; a repo turns it on for its YAML.
 */
export const MULTI_KEY_ITEM_SPACING: KitRule = {
  /**
   * Builds the rule's listeners for one linted file.
   *
   * @param context - the rule context for the file being linted.
   * @returns the listeners, keyed by the AST node they visit.
   */
  create(context) {
    const { sourceCode } = context;
    const { lines, text } = sourceCode;

    /*
     * The last content line of each keep-chomping block scalar seen so far,
     * which a list's exit reads once every item in it has been visited.
     */
    const keepScalarEnds = new Set<number>();

    return {
      /**
       * Remembers where a keep-chomping block scalar's content ends.
       *
       * @param scalar - a YAML scalar node.
       */
      YAMLScalar(scalar: unknown) {
        if (
          isNode(scalar) &&
          "chomping" in scalar &&
          scalar.chomping === "keep"
        ) {
          keepScalarEnds.add(lastContentLine({ lines, node: scalar }));
        }
      },

      /**
       * Checks each gap between a block list's items, once all of them have
       * been visited.
       *
       * @param sequence - a YAML sequence node.
       */
      "YAMLSequence:exit"(sequence: unknown) {
        if (!isBlockSequence(sequence)) {
          return;
        }

        const { column } = sequence.loc.start;

        sequence.entries.forEach((later, index) => {
          const earlier = sequence.entries[index - 1];

          if (!isNode(earlier) || !isNode(later)) {
            return;
          }

          if (!isMultiKey(earlier) && !isMultiKey(later)) {
            return;
          }

          const last = lastContentLine({ lines, node: earlier });

          /*
           * The later item's `-` line, which is its first line unless the
           * `-` stands alone above it; found as the last line in the gap
           * with only whitespace before a `-` at the list's column.
           */
          const next =
            last +
            1 +
            lines
              .slice(last, later.loc.start.line)
              .findLastIndex(
                (line) =>
                  line.slice(0, column).trim() === "" &&
                  line.slice(column).startsWith("-")
              );

          if (hasBlankLine({ from: last, lines, to: next })) {
            return;
          }

          const fixAfter = fixLine({ column, last, lines, next });

          context.report({
            fix:
              keepScalarEnds.has(last) && fixAfter === last
                ? null
                : (fixer) => {
                    const offset = sourceCode.getIndexFromLoc({
                      column: 0,
                      line: fixAfter + 1,
                    });
                    const isCrlf = text.slice(offset - 2, offset) === "\r\n";

                    return fixer.insertTextBeforeRange(
                      [offset, offset],
                      isCrlf ? "\r\n" : "\n"
                    );
                  },
            loc: later.loc.start,
            messageId: "blank",
          });
        });
      },
    };
  },
  meta: {
    docs: {
      description:
        "require a blank line around a YAML list item that's a mapping with " +
        "more than one key",
      recommended: false,
      url: "https://github.com/jjloneman/jj-kit/tree/main/packages/eslint-plugin#multi-key-item-spacing",
    },
    fixable: "whitespace",

    /*
     * The rule reads YAML nodes, so ESLint refuses to run it on another
     * language's files with a config error naming the rule.
     */
    languages: ["yml/yaml"],
    messages: {
      blank:
        "Put a blank line between these list items, since one of them is a " +
        "mapping with more than one key.",
    },
    schema: [],
    type: "layout",
  },
};
