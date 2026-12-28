import { RuleTester } from "eslint";
import tseslint from "typescript-eslint";
import { describe, test } from "vitest";

import { NO_FIRST_ONLY_REPLACE } from "./no-first-only-replace.ts";

/*
 * RuleTester calls `describe` and `it` itself, so hand it Vitest's.
 *
 * - Espree, the default parser, reads every case but the casts, which name
 *   TypeScript's parser.
 */
RuleTester.describe = describe;
RuleTester.it = test;
RuleTester.itOnly = test.only;

/** Runs the rule's cases, one Vitest test each. */
const RULE_TESTER = new RuleTester();

/** TypeScript's parser, for the cases with a cast. */
const TYPESCRIPT = { parser: tseslint.parser };

/**
 * Builds an invalid case for code that holds one `.replace(`, which the
 * suggestion turns into `.replaceAll(`.
 *
 * @returns the case.
 */
function reported({
  code,
  name,
  ...options
}: {
  /** The code. */
  code: string;

  /** The parser to read it with, when it isn't espree. */
  languageOptions?: typeof TYPESCRIPT;

  /** What the case shows. */
  name: string;
}): RuleTester.InvalidTestCase {
  return {
    ...options,
    code,
    errors: [
      {
        messageId: "firstOnly",
        suggestions: [
          {
            messageId: "replaceAll",
            output: code.replace(".replace(", ".replaceAll("),
          },
        ],
      },
    ],
    name,
  };
}

RULE_TESTER.run("no-first-only-replace", NO_FIRST_ONLY_REPLACE, {
  invalid: [
    {
      code: String.raw`text.replace("\n", "\r\n");`,
      errors: [
        {
          column: 6,
          data: { pattern: String.raw`"\n"` },
          endColumn: 13,
          messageId: "firstOnly",
          suggestions: [
            {
              data: { pattern: String.raw`"\n"` },
              messageId: "replaceAll",
              output: String.raw`text.replaceAll("\n", "\r\n");`,
            },
          ],
        },
      ],
      name: "a newline turned into another line ending, underlined",
    },
    ...[
      String.raw`"\r\n"`,
      String.raw`"\r"`,
      String.raw`"\t"`,
      String.raw`"\\"`,
      String.raw`"\""`,
      `"'"`,
      '"$"',
      '"%"',
      '"&"',
      '"*"',
      '"<"',
      '">"',
      '"["',
      '"]"',
      '"{"',
      '"|"',
      '"}"',
      '".."',
      '"../"',
      '"/.."',
      '"/../"',
      '"%20"',
      '"%2f%2F"',
    ].map((pattern) =>
      reported({
        code: `text.replace(${pattern}, "x");`,
        name: `the pattern ${pattern}`,
      })
    ),
    reported({
      code: 'text.replace(" ", "%20");',
      name: "any pattern turned into a URL escape",
    }),
    reported({
      code: 'text.replace("&", escape);',
      name: "a replacement that can't be read",
    }),
    reported({
      code: 'text.replace("&", (mark) => mark + mark);',
      name: "a replacement function",
    }),
    reported({
      code: "text.replace(`&`, `and`);",
      name: "a template with nothing to fill in",
    }),
    reported({
      code: 'text.replace("." + "." + "/", "");',
      name: "a pattern joined from strings",
    }),
    reported({
      code: 'const AMP = "&"; text.replace(AMP, "and");',
      name: "a pattern in a const",
    }),
    reported({
      code: 'text?.replace("&", "and");',
      name: "an optional call",
    }),
    reported({
      code: 'text.replace("&" as string, "and");',
      languageOptions: TYPESCRIPT,
      name: "a pattern with a cast",
    }),
    reported({
      code: String.raw`text.replace("\r", "");`,
      name: "a lone removal of a carriage return",
    }),
    reported({
      code: 'text.replace("<", "").replaceAll(">", "");',
      name: "half of a pair that isn't brackets, braces or quotes",
    }),
    reported({
      code: String.raw`text.replace("\n", "").replaceAll("a", "b");`,
      name: "a newline's removal before another replacement",
    }),
    reported({
      code: String.raw`text.replaceAll("a", "b").replace("\n", "");`,
      name: "a newline's removal after another replacement",
    }),
    reported({
      code: 'text.replace("[", "").replaceAll("]", "");',
      name: "an opening bracket before a replaceAll",
    }),
    {
      code: 'text.replace("]", "").replace("[", "");',
      errors: [
        {
          column: 6,
          messageId: "firstOnly",
          suggestions: [
            {
              messageId: "replaceAll",
              output: 'text.replaceAll("]", "").replace("[", "");',
            },
          ],
        },
        {
          column: 23,
          messageId: "firstOnly",
          suggestions: [
            {
              messageId: "replaceAll",
              output: 'text.replace("]", "").replaceAll("[", "");',
            },
          ],
        },
      ],
      name: "a pair the wrong way round",
    },
    {
      code: 'text.replace("[", "(").replace("]", ")");',
      errors: [
        {
          column: 6,
          messageId: "firstOnly",
          suggestions: [
            {
              messageId: "replaceAll",
              output: 'text.replaceAll("[", "(").replace("]", ")");',
            },
          ],
        },
        {
          column: 24,
          messageId: "firstOnly",
          suggestions: [
            {
              messageId: "replaceAll",
              output: 'text.replace("[", "(").replaceAll("]", ")");',
            },
          ],
        },
      ],
      name: "a pair that's swapped, not removed",
    },
    reported({
      code: 'text = text.replace("&", "and");',
      name: "an assignment back outside any loop",
    }),
    reported({
      code: 'for (const text of texts) { list = text.replace("&", "and"); }',
      name: "an assignment to something else in a loop",
    }),
    reported({
      code: 'for (let text of texts) { text = text.replace("&", "and"); }',
      name: "an assignment back to a variable each round sets anew",
    }),
    reported({
      code: 'while (next()) { run(() => { text = text.replace("&", ""); }); }',
      name: "an assignment back in a function inside a loop",
    }),
    reported({
      code: 'while (next()) { use(text.replace("&", "and")); }',
      name: "a call in a loop that assigns nothing",
    }),
    reported({
      code: 'for (const row of rows) row.name = row.name.replace("&", "and");',
      name: "a property of what each round reads anew",
    }),
    reported({
      code: 'for (const row of rows) row!.a.b = row!.a.b.replace("&", "and");',
      languageOptions: TYPESCRIPT,
      name: "a nested property of what each round reads anew, with a cast",
    }),
    reported({
      code: 'for (let i = 0; i < 9; i++) a[i] = a[i].replace("&", "and");',
      name: "an item the loop's own index names",
    }),
    reported({
      code: 'for (text = text.replace("&", "and"); next(); ) {}',
      name: "an assignment back in a for's first part, which runs once",
    }),
    reported({
      code: 'for (const a of (b = b.replace("&", "and"))) {}',
      name: "an assignment back in the list a for...of reads, once",
    }),
    reported({
      code: 'for (const a in (b = b.replace("&", "and"))) {}',
      name: "an assignment back in the object a for...in reads, once",
    }),
    reported({
      code: 'while (next()) text += text.replace("&", "and");',
      name: "a result added on in a loop",
    }),
    reported({
      code: 'while (next()) text = on ? text.replace("*", read()) : text;',
      name: "a repeated call in a conditional, which it doesn't follow",
    }),
  ],
  valid: [
    {
      code: String.raw`text.replaceAll("\n", "\r\n");`,
      name: "replaceAll",
    },
    {
      code: 'text.replace("name:", "title:");',
      name: "a longer pattern, which may mean the first match",
    },
    { code: 'text.replace("a", "b");', name: "a letter" },
    { code: 'text.replace("a", rest);', name: "a letter, and any replacement" },
    { code: 'text.replace(" ", "%20 ");', name: "a URL escape with more" },
    { code: 'text.replace(/&/u, "and");', name: "a regex" },
    { code: 'text.replace(42, "and");', name: "a number" },
    { code: 'text.replace(`&${rest}`, "");', name: "a template to fill in" },
    { code: 'text.replace("&" + rest, "");', name: "a sum it can't read" },
    { code: 'text.replace(rest + "&", "");', name: "a sum opened by another" },
    { code: 'text.replace("&" - "&", "");', name: "a difference" },
    { code: 'text.replace(read(), "");', name: "a pattern from a call" },
    { code: 'text.replace(AMP, "and");', name: "a pattern set elsewhere" },
    {
      code: 'let amp = "&"; text.replace(amp, "and");',
      name: "a pattern in a let",
    },
    {
      code: "const { amp } = marks; text.replace(amp, 1);",
      name: "a pattern taken from an object",
    },
    {
      code: "for (const amp of marks) { text.replace(amp, 1); }",
      name: "a pattern from a loop",
    },
    {
      code: "function swap(amp) { return text.replace(amp, 1); }",
      name: "a pattern from a parameter",
    },
    {
      code: "const A = B; const B = A; text.replace(A, 1);",
      name: "two consts set from each other",
    },
    { code: 'location.replace("..");', name: "a call with one argument" },
    { code: 'replace("&", "and");', name: "a function of that name" },
    { code: 'text["replace"]("&", "and");', name: "a method in brackets" },
    { code: 'text[replace]("&", "and");', name: "a computed method" },
    {
      code: 'class A { #replace() {} b() { this.#replace("&", "and"); } }',
      name: "a private method",
    },
    { code: 'text.swap("&", "and");', name: "another method" },
    ...[String.raw`"\n"`, String.raw`"\r\n"`, '"$"', '"%"'].map((pattern) => ({
      code: `text.replace(${pattern}, "");`,
      name: `a lone removal of ${pattern}`,
    })),
    ...[
      ["[", "]"],
      ["{", "}"],
      ["'", "'"],
    ].map(([open, close]) => ({
      code: `text.replace("${String(open)}", "").replace("${String(close)}", "");`,
      name: `the marks ${String(open)}${String(close)} taken off a value`,
    })),
    {
      code: `text.replace('"', "").replace('"', "");`,
      name: "double quotes taken off a value",
    },
    {
      code: '(text.replace("[", "") as string)!.replace("]", "");',
      languageOptions: TYPESCRIPT,
      name: "a pair taken off a value, with casts between",
    },
    { code: 'text.replace("", "%20");', name: "an empty pattern" },
    {
      code: 'while (path.includes("../")) path = path.replace("../", "");',
      name: "a removal repeated until none is left",
    },
    {
      code: 'do { a.path = a.path.trim().replace("../", "").trim(); } while (b);',
      name: "a repeated removal among other calls, on a property",
    },
    {
      code: 'for (let p = q; p.includes("../"); p = p.replace("../", "")) {}',
      name: "a removal repeated by a for",
    },
    {
      code: 'for (const v of vs) for (b = b.replace("*", v); next(); ) {}',
      name: "a for's first part that an outer loop repeats",
    },
    {
      code: 'for (const key of keys) a[0] = a[0].replace("*", key);',
      name: "one item filled in a mark at a time",
    },
    {
      code: 'for (const value of values) text = text.replace("*", value);',
      name: "a template filled in one mark at a time",
    },
    {
      code: 'for (const key in values) text = text?.replace("*", key);',
      name: "an optional call repeated",
    },
    {
      code: 'while (next()) text = text!.replace("&", "") as string;',
      languageOptions: TYPESCRIPT,
      name: "a repeated call among casts",
    },
  ],
});
