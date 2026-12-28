import type { Rule, SourceCode } from "eslint";

import { type KitRule, ruleDocsUrl } from "./kit-rule.ts";
import { findTable, type Node, unwrapType } from "./test-call.ts";

/** A template, such as a title or a table's rows. */
type Template = Extract<Node, { type: "TemplateLiteral" }>;

/** A title's text, as far as the file spells it out. */
type Title = {
  /** Whether every part of it could be read. */
  isWhole: boolean;

  /** The text, with {@link UNREAD} where a part couldn't be read. */
  text: string;
};

/** The key each row is described by. */
const KEY = "description";

/**
 * A key in a title, as Vitest 5.1.2's `formatTitle` reads one: it runs on
 * through letters, digits, `_`, `$` and full stops, so `$description.` names
 * another key.
 */
const TITLE_KEY = /\$[$\p{ID_Continue}.]+/gu;

/**
 * What Vitest replaces in a title before it reads the keys: `%%`, which
 * escapes a `%`, and `%#` and `%$`, which print the row's number.
 */
const PLACEHOLDER = /%[#$%]/gu;

/** Stands for a part of a title that can't be read, and ends any key. */
const UNREAD = "\0";

/**
 * Tells whether a template table has a `description` column.
 *
 * - It reads the columns as Vitest 5.1.2's `formatTemplateString` does, which
 *   trims the whole template, then strips only spaces from each name, so a tab
 *   beside one makes another key.
 *
 * @param template - the template.
 * @returns whether it does.
 */
function hasDescriptionColumn(template: Template): boolean {
  return readTemplate(template)
    .join("")
    .trim()
    .replaceAll(" ", "")
    .split("\n", 1)
    .some((header) => header.split("|").includes(KEY));
}

/**
 * Tells whether a title names its row by `$description`.
 *
 * @param text - the title's text.
 * @returns whether it does.
 */
function hasDescriptionKey(text: string): boolean {
  // Any digit stands for the row's number, since either way it joins a key.
  const filled = text.replaceAll(PLACEHOLDER, (placeholder) =>
    placeholder === "%%" ? "%" : "0"
  );

  return [...filled.matchAll(TITLE_KEY)].some(([key]) => key === `$${KEY}`);
}

/**
 * Tells whether a row written in place has no `description` for Vitest to
 * print.
 *
 * - A row it can't read, such as a variable or an object with a spread or a
 *   computed key, isn't told to be missing one.
 *
 * @param row - the row.
 * @returns whether it has none.
 */
function isMissingDescription(row: Node): boolean {
  const value = unwrapType(row);

  switch (value.type) {
    // Vitest reads the first item of a row that's a list.
    case "ArrayExpression": {
      const [first] = value.elements;

      return (
        first === undefined ||
        first === null ||
        unwrapType(first).type === "ArrayExpression" ||
        isMissingDescription(first)
      );
    }

    case "Literal":
    case "TemplateLiteral":
    case "UnaryExpression": {
      return true;
    }

    case "ObjectExpression": {
      return !value.properties.some(
        (property) =>
          property.type === "SpreadElement" ||
          property.computed ||
          (property.key.type === "Identifier"
            ? property.key.name === KEY
            : property.key.type === "Literal" && property.key.value === KEY)
      );
    }

    default: {
      return false;
    }
  }
}

/**
 * Reads the text around a template's expressions, with its escapes read as
 * JavaScript reads them.
 *
 * @param template - the template.
 * @returns each part's text, empty for one with an invalid escape, which only
 *   a tagged template may hold and which its tag gets as `undefined`.
 */
function readTemplate(template: Template): string[] {
  return template.quasis.map(({ value }) => value.cooked ?? "");
}

/**
 * Reads a title written as a string, a template or a `+` of them.
 *
 * @param node - the title.
 * @returns its text.
 */
function readTitle(node: Node): Title {
  const value = unwrapType(node);

  if (value.type === "Literal" && typeof value.value === "string") {
    return { isWhole: true, text: value.value };
  }

  if (value.type === "BinaryExpression" && value.operator === "+") {
    const left = readTitle(value.left);
    const right = readTitle(value.right);

    return {
      isWhole: left.isWhole && right.isWhole,
      text: left.text + right.text,
    };
  }

  if (value.type === "TemplateLiteral") {
    return {
      isWhole: value.expressions.length === 0,
      text: readTemplate(value).join(UNREAD),
    };
  }

  return { isWhole: false, text: UNREAD };
}

/**
 * Lists the rows with no `description`, of a table written in place.
 *
 * @param rows - the rows' list, or the template that holds them.
 * @returns each such row, or the template when it has no such column.
 */
function rowsMissingDescription(rows: Node): Node[] {
  const list = unwrapType(rows);

  if (list.type === "TemplateLiteral") {
    return hasDescriptionColumn(list) ? [] : [list];
  }

  return list.type === "ArrayExpression"
    ? list.elements.filter((row) => row !== null).filter(isMissingDescription)
    : [];
}

/**
 * Asks each table of tests, such as `test.each(rows)("reads $description")`,
 * to name its rows by a `description`, so a failure reads as a sentence.
 *
 * - Once the title holds `$description`, it reports each row written in place
 *   that has none, which Vitest would name `undefined`.
 */
export const TABLE_TEST_DESCRIPTION: KitRule = {
  /**
   * Checks each table's title, then its rows.
   *
   * @param context - the rule's context, from ESLint.
   * @returns the rule's listeners.
   */
  create(context: Rule.RuleContext): Rule.RuleListener {
    const { sourceCode }: { sourceCode: SourceCode } = context;

    return {
      /**
       * Reports a table whose title has no `$description`, or whose rows have
       * no `description`.
       *
       * @param call - the call, a table or not.
       */
      CallExpression(call): void {
        const table = findTable({ call, sourceCode });
        const title = table?.args[0];

        if (table?.rows === undefined || title === undefined) {
          return;
        }

        const { isWhole, text } = readTitle(title);

        if (hasDescriptionKey(text)) {
          for (const node of rowsMissingDescription(table.rows)) {
            context.report({ messageId: "row", node });
          }
        } else if (isWhole) {
          context.report({ messageId: "title", node: title });
        }
      },
    };
  },
  meta: {
    docs: {
      description:
        "Require a table test's title to hold `$description`, and its rows a `description`.",
      recommended: false,
      url: ruleDocsUrl("table-test-description"),
    },

    // It reads JavaScript's calls, so ESLint refuses it, naming the rule, on a
    // file another language plugin parses.
    languages: ["js/js"],
    messages: {
      row: "Give each row a `description`, which this table's title names it by.",
      title:
        "Name a table test by `$description`, with no letter, digit or full stop right after it, and give each row a `description` that finishes the sentence.",
    },
    schema: [],
    type: "suggestion",
  },
};
