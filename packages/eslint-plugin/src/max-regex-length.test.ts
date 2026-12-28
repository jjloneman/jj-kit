import { RuleTester } from "eslint";
import { runInNewContext } from "node:vm";
import tseslint from "typescript-eslint";
import { describe, expect, test } from "vitest";

import { MAX_REGEX_LENGTH } from "./max-regex-length.ts";

/*
 * RuleTester calls `describe` and `it` itself, so hand it Vitest's.
 *
 * - Most rows lower `max` to 20, so a fixture reaches past it in a line short
 *   enough to read; a few keep the default of 80.
 */
RuleTester.describe = describe;
RuleTester.it = test;
RuleTester.itOnly = test.only;

/** A limit low enough for short fixtures. */
const SHORT: [{ max: number }] = [{ max: 20 }];

/** A limit even a short fixture's regex can't fit on a line of its own. */
const TINY: [{ max: number }] = [{ max: 10 }];

/** A fixed row: code that binds `X` to a regex, and what the fix makes it. */
type FixedRow = {
  /** The code, which binds the regex to `X`. */
  code: string;

  /** The row's name in the test output. */
  name: string;

  /** The fixed code, which binds the same regex to `X`. */
  output: string;
};

/** Every row the fix rewrites, whose regex must keep its source and flags. */
const FIXED_ROWS: FixedRow[] = [
  {
    code: "let X; class P { static { X = /aaaa|bbbbbb/; } }",
    name: "a literal in a class's static block, which runs once",
    output: [
      "let X; class P { static { X = new RegExp(",
      "  [",
      "    String.raw`aaaa`,",
      "    String.raw`bbbbbb`,",
      '  ].join("|")',
      "); } }",
    ].join("\n"),
  },
  {
    code: ["let X;", "X = /aaaaaa|bbbbbb/;"].join("\r\n"),
    name: "a literal on a CRLF file's last line, with no line break after",
    output: [
      "let X;",
      "X = new RegExp(",
      "  [",
      "    String.raw`aaaaaa`,",
      "    String.raw`bbbbbb`,",
      '  ].join("|")',
      ");",
    ].join("\r\n"),
  },
  {
    code: "const X = /aaaaaa|bbbbbb|cccccc/u;",
    name: "a literal that's one alternation, with its flags",
    output: [
      "const X = new RegExp(",
      "  [",
      "    String.raw`aaaaaa`,",
      "    String.raw`bbbbbb`,",
      "    String.raw`cccccc`,",
      '  ].join("|"),',
      '  "u"',
      ");",
    ].join("\n"),
  },
  {
    code: String.raw`const X = /\d+|\/aaaa|[|]bbbb/;`,
    name: "a literal with no flags, an escaped slash and a class's `|`",
    output: [
      "const X = new RegExp(",
      "  [",
      String.raw`    String.raw` + "`" + String.raw`\d+` + "`,",
      String.raw`    String.raw` + "`" + String.raw`\/aaaa` + "`,",
      "    String.raw`[|]bbbb`,",
      '  ].join("|")',
      ");",
    ].join("\n"),
  },
  {
    code: String.raw`const X = /^\s*(?:aaaaaaaaaa|bbbbbbbbbb)(?![\w-])/u;`,
    name: "a group's alternation, with a prefix and a suffix",
    output: [
      "const X = new RegExp(",
      "  String.raw`^" + String.raw`\s*(?:` + "` +",
      "    [",
      "      String.raw`aaaaaaaaaa`,",
      "      String.raw`bbbbbbbbbb`,",
      '    ].join("|") +',
      "    String.raw`)" + String.raw`(?![\w-])` + "`,",
      '  "u"',
      ");",
    ].join("\n"),
  },
  {
    code: "const X = /(?:aaaaaa|bbbbbb)+/;",
    name: "a quantified group, its quantifier in the suffix",
    output: [
      "const X = new RegExp(",
      "  String.raw`(?:` +",
      "    [",
      "      String.raw`aaaaaa`,",
      "      String.raw`bbbbbb`,",
      '    ].join("|") +',
      "    String.raw`)+`",
      ");",
    ].join("\n"),
  },
  {
    code: "const X = /(?<word>aaaaaa|bbbbbb)/v;",
    name: "a named group under the v flag",
    output: [
      "const X = new RegExp(",
      "  String.raw`(?<word>` +",
      "    [",
      "      String.raw`aaaaaa`,",
      "      String.raw`bbbbbb`,",
      '    ].join("|") +',
      "    String.raw`)`,",
      '  "v"',
      ");",
    ].join("\n"),
  },
  {
    code: "const X = /aaaaaaaa||bbbbbbbb/;",
    name: "an empty alternative, kept as an empty piece",
    output: [
      "const X = new RegExp(",
      "  [",
      "    String.raw`aaaaaaaa`,",
      "    String.raw``,",
      "    String.raw`bbbbbbbb`,",
      '  ].join("|")',
      ");",
    ].join("\n"),
  },
  {
    code: 'const X = new RegExp("\\\\d+|aaaaaa|bbbbbb", "g");',
    name: "a string source, its flags argument kept",
    output: [
      "const X = new RegExp([",
      String.raw`  String.raw` + "`" + String.raw`\d+` + "`,",
      "  String.raw`aaaaaa`,",
      "  String.raw`bbbbbb`,",
      '].join("|"), "g");',
    ].join("\n"),
  },
  {
    code: "const X = RegExp(`\\\\d+|aaaaaa|bbbbbb`);",
    name: "a plain template source, called without new",
    output: [
      "const X = RegExp([",
      String.raw`  String.raw` + "`" + String.raw`\d+` + "`,",
      "  String.raw`aaaaaa`,",
      "  String.raw`bbbbbb`,",
      '].join("|"));',
    ].join("\n"),
  },
  {
    code: [
      "const X = new RegExp(",
      "  String.raw`\\u|aaaaaa|bbbbbb`,",
      '  "i"',
      ");",
    ].join("\n"),
    name: "a String.raw source with an invalid escape, read raw",
    output: [
      "const X = new RegExp(",
      "  [",
      "    String.raw`\\u`,",
      "    String.raw`aaaaaa`,",
      "    String.raw`bbbbbb`,",
      '  ].join("|"),',
      '  "i"',
      ");",
    ].join("\n"),
  },
  {
    code: 'const X = globalThis.RegExp("aaaaaa|bbbbbb");',
    name: "a globalThis.RegExp call",
    output: [
      "const X = globalThis.RegExp([",
      "  String.raw`aaaaaa`,",
      "  String.raw`bbbbbb`,",
      '].join("|"));',
    ].join("\n"),
  },
  {
    code: ["let X;", "{", "  X = /aaaaaa|bbbbbb/;", "}"].join("\r\n"),
    name: "an indented literal in a CRLF file, which keeps both",
    output: [
      "let X;",
      "{",
      "  X = new RegExp(",
      "    [",
      "      String.raw`aaaaaa`,",
      "      String.raw`bbbbbb`,",
      '    ].join("|")',
      "  );",
      "}",
    ].join("\r\n"),
  },
];

/** Runs the rule's cases, one Vitest test each. */
const RULE_TESTER = new RuleTester();

RULE_TESTER.run("max-regex-length", MAX_REGEX_LENGTH, {
  invalid: [
    ...FIXED_ROWS.map((row) => ({
      ...row,
      errors: [{ messageId: "long" }],
      options: TINY,
    })),
    {
      code: `/${"a".repeat(78)}/u.test(s);`,
      errors: [
        {
          column: 1,
          data: { column: "81", max: "80" },
          endColumn: 82,
          line: 1,
          messageId: "long",
        },
      ],
      name: "a literal one column past the default of 80, with no alternation",
      output: null,
    },
    {
      code: `const X = /${"a".repeat(76)}/u;`,
      errors: [{ data: { column: "89", max: "80" }, messageId: "long" }],
      name: "a literal that would pass 80 on a line of its own, two columns in",
      output: null,
    },
    {
      code: `/${"😀".repeat(18)}/u.test(s);`,
      errors: [{ data: { column: "21", max: "20" }, messageId: "long" }],
      name: "astral characters, each counted once",
      options: SHORT,
      output: null,
    },
    {
      code: "/\taaaaaaaaaaaaaaaaaa/.test(s);",
      errors: [{ data: { column: "21", max: "20" }, messageId: "long" }],
      name: "a tab in a regex, counted as one column",
      options: SHORT,
      output: null,
    },
    {
      code: "const X = /(?=aaaaaa|bbbbbb)/;",
      errors: [{ messageId: "long" }],
      name: "a lookahead spanning the pattern, left unfixed",
      options: TINY,
      output: null,
    },
    {
      code: "const X = /(?:aaaa|bbbb)(?:cccc|dddd)/;",
      errors: [{ messageId: "long" }],
      name: "two groups with alternations, left unfixed",
      options: TINY,
      output: null,
    },
    {
      code: "const X = /^aaaaaaaaaaa(ab|c)dddddddd$/;",
      errors: [{ messageId: "long" }],
      name: "a small group in a long pattern, left unfixed",
      options: TINY,
      output: null,
    },
    {
      code: "const X = /aaaaaa`|bbbbbb/;",
      errors: [{ messageId: "long" }],
      name: "a backtick, which String.raw can't hold",
      options: TINY,
      output: null,
    },
    {
      code: "const X = /[${]aaaa|bbbbbb/;",
      errors: [{ messageId: "long" }],
      name: "a `${`, which would open a substitution",
      options: TINY,
      output: null,
    },
    {
      code: String.raw`const X = new RegExp("aaaa\t|bbbbbb");`,
      errors: [{ messageId: "long" }],
      name: "a control character, which String.raw would write raw",
      options: TINY,
      output: null,
    },
    {
      code: String.raw`const X = new RegExp("\uD800|bbbbbb");`,
      errors: [{ messageId: "long" }],
      name: "a lone surrogate, which a file can't hold",
      options: TINY,
      output: null,
    },
    {
      code: 'const X = new RegExp("(aaaa|bbbbbb", "u");',
      errors: [{ messageId: "long" }],
      name: "a pattern regexpp can't parse",
      options: TINY,
      output: null,
    },
    {
      code: 'const X = new RegExp("aaaa|bbbbbb", flags);',
      errors: [{ messageId: "long" }],
      name: "flags that aren't a literal",
      options: TINY,
      output: null,
    },
    {
      code: 'const X = new RegExp("aaaa|bbbbbb", "u", 1);',
      errors: [{ messageId: "long" }],
      name: "a third argument, which leaves the flags unread",
      options: TINY,
      output: null,
    },
    {
      code: 'const X = new RegExp("aaaa|bbbbbb", ...f);',
      errors: [{ messageId: "long" }],
      name: "spread flags",
      options: TINY,
      output: null,
    },
    {
      code: 'const X = new RegExp(/aaaa|bbbbbb/, "g");',
      errors: [{ messageId: "long" }],
      name: "a literal that's a RegExp call's source, left unfixed",
      options: TINY,
      output: null,
    },
    {
      code: "const String = {}; const X = /aaaa|bbbbbb/;",
      errors: [{ messageId: "long" }],
      name: "a shadowed String, which the fix can't write String.raw under",
      options: TINY,
      output: null,
    },
    {
      code: 'const X = new RegExp("aaaaaaaaaaaa" + y);',
      errors: [{ messageId: "long" }],
      name: "a concatenated piece, reported without a fix",
      options: TINY,
      output: null,
    },
    {
      code: "const X = new RegExp(`aaaaaaaaaaaa${y}b`);",
      errors: [
        { column: 22, messageId: "long" },
        { column: 38, messageId: "long" },
      ],
      name: "each of a template's pieces, measured with the whole template",
      options: TINY,
      output: null,
    },
    {
      code: [
        "const X = new RegExp(",
        "  [",
        '    "aaaaaaaaaaaaaaa",',
        '    "b",',
        '  ].join("|")',
        ");",
      ].join("\n"),
      errors: [{ line: 3, messageId: "long" }],
      name: "a joined array's piece, as the fix leaves a long alternative",
      options: TINY,
      output: null,
    },
    {
      code: [
        "const X = new RegExp(",
        "  y",
        '    ? "a"',
        '    : "aaaaaaaaaaaaaaaa"',
        ");",
      ].join("\n"),
      errors: [{ line: 4, messageId: "long" }],
      name: "a conditional's branch",
      options: TINY,
      output: null,
    },
    {
      code: ["const X = new RegExp(`aaaaaaaaaaaaaaaaaaaaaaa", "b`);"].join(
        "\n"
      ),
      errors: [{ data: { column: "45", max: "10" }, messageId: "long" }],
      name: "a template spanning lines, measured on its widest one",
      options: TINY,
      output: null,
    },
    {
      code: [
        "const X = new RegExp(`${",
        '  "aaaaaaaaaaaaaaaaaaaa"',
        "}`);",
      ].join("\n"),
      errors: [
        { line: 2, messageId: "long" },
        { line: 3, messageId: "long" },
      ],
      name: "a string in a template's substitution, which Prettier joins",
      options: TINY,
      output: null,
    },
    {
      code: [
        'import RegExp from "regexp";',
        'const X = globalThis.RegExp("aaaa|bbbbbb");',
      ].join("\n"),
      errors: [{ messageId: "long" }],
      name: "a string under an imported RegExp, which its fix never names",
      options: TINY,
      output: [
        'import RegExp from "regexp";',
        "const X = globalThis.RegExp([",
        "  String.raw`aaaa`,",
        "  String.raw`bbbbbb`,",
        '].join("|"));',
      ].join("\n"),
    },
    {
      code: ['import RegExp from "regexp";', "const X = /aaaa|bbbbbb/;"].join(
        "\n"
      ),
      errors: [{ messageId: "long" }],
      name: "a literal under an imported RegExp, which the fix would name",
      options: TINY,
      output: null,
    },
    {
      code: "if (y) X = typeof/aaaaaa|bbbbbb/;",
      errors: [{ messageId: "long" }],
      name: "a literal glued to a keyword, which keeps a space after it",
      options: TINY,
      output: [
        "if (y) X = typeof new RegExp(",
        "  [",
        "    String.raw`aaaaaa`,",
        "    String.raw`bbbbbb`,",
        '  ].join("|")',
        ");",
      ].join("\n"),
    },
    {
      code: "function f(s) { return /aaaa|bbbbbb/.test(s); }",
      errors: [{ messageId: "long" }],
      name: "a literal inside a function, left for the author to hoist",
      options: TINY,
      output: null,
    },
    {
      code: "const X = `${/aaaaaaaa/.source}`;",
      errors: [{ messageId: "long" }],
      name: "a literal in a substitution, which Prettier never moves",
      options: TINY,
      output: null,
    },
    {
      code: [
        "interface RegExp { x: 1 }",
        "type String = number;",
        'const X = new RegExp("aaaa|bbbbbb");',
        "const Y = /cccc|dddddd/;",
      ].join("\n"),
      errors: [
        { line: 3, messageId: "long" },
        { line: 4, messageId: "long" },
      ],
      languageOptions: { parser: tseslint.parser },
      name: "type-only RegExp and String declarations, which bind no value",
      options: TINY,
      output: [
        "interface RegExp { x: 1 }",
        "type String = number;",
        "const X = new RegExp([",
        "  String.raw`aaaa`,",
        "  String.raw`bbbbbb`,",
        '].join("|"));',
        "const Y = new RegExp(",
        "  [",
        "    String.raw`cccc`,",
        "    String.raw`dddddd`,",
        '  ].join("|")',
        ");",
      ].join("\n"),
    },
    {
      code: "const X = new RegExp(String.raw`aaaaaaaaaaaaa` + y);",
      errors: [{ messageId: "long" }],
      name: "a String.raw piece, measured with its tag",
      options: SHORT,
      output: null,
    },
    {
      code: 'const X = new RegExp(y || "aaaa|bbbbbbbbbb");',
      errors: [{ messageId: "long" }],
      name: "a piece on the right of `||`",
      options: TINY,
      output: null,
    },
    {
      code: 'const X = new RegExp(y ?? "aaaa|bbbbbbbbbb");',
      errors: [{ messageId: "long" }],
      name: "a piece past a `??`, reported without a fix",
      options: TINY,
      output: null,
    },
    {
      code: [
        'const X = new RegExp("aaaa|bbbbbb" as string);',
        'const Y = new RegExp("cccc|dddddd" satisfies string);',
        'const Z = new RegExp(("eeee|ffffff")!);',
        'const W = new RegExp(<string>"gggg|hhhhhh");',
      ].join("\n"),
      errors: [
        { line: 1, messageId: "long" },
        { line: 2, messageId: "long" },
        { line: 3, messageId: "long" },
        { line: 4, messageId: "long" },
      ],
      languageOptions: { parser: tseslint.parser },
      name: "pieces under TypeScript's as, satisfies, ! and <string>",
      options: TINY,
      output: null,
    },
    {
      code: ["function f(s) {", "  return /aaaaaaaaaaaa/u.test(s);", "}"].join(
        "\n"
      ),
      errors: [
        { data: { column: "24", max: "20" }, line: 2, messageId: "long" },
      ],
      name: "a literal after a return that opens its line, measured as it is",
      options: SHORT,
      output: null,
    },
    {
      code: "class P { pattern = /aaaa|bbbbbb/; }",
      errors: [{ messageId: "long" }],
      name: "a literal in a class field, built for every instance",
      options: TINY,
      output: null,
    },
    {
      code: "for (const s of l) { X = /aaaa|bbbbbb/; }",
      errors: [{ messageId: "long" }],
      name: "a literal in a loop, built on every pass",
      options: TINY,
      output: null,
    },
    {
      code: ["const O = {", "  id: /aaaaaaaaaaaaa/,", "};"].join("\n"),
      errors: [
        { data: { column: "21", max: "20" }, line: 2, messageId: "long" },
      ],
      name: "a literal after a key's colon, which Prettier keeps on the line",
      options: SHORT,
      output: null,
    },
    {
      code: [
        'const A = "aaaaaaaaaaaaaaaaaa";',
        "const X = new RegExp(A);",
      ].join("\n"),
      errors: [
        {
          data: { column: "30", max: "20" },
          line: 1,
          messageId: "longPiece",
        },
      ],
      name: "a named string a RegExp call reads",
      options: SHORT,
      output: null,
    },
    {
      code: [
        "const A = String.raw`aaaaaaaaaaaaaaaaaa`;",
        "const B = `^${A}`;",
        'const X = new RegExp(B, "u");',
      ].join("\n"),
      errors: [{ line: 1, messageId: "longPiece" }],
      name: "a named String.raw piece read through a template's substitution",
      options: SHORT,
      output: null,
    },
    {
      code: [
        'const PARTS = ["aaaaaaaaaaaaaaaaaa", "b"];',
        'const X = new RegExp(PARTS.join("|"));',
      ].join("\n"),
      errors: [{ line: 1, messageId: "longPiece" }],
      name: "a piece of a named array a RegExp call joins",
      options: SHORT,
      output: null,
    },
    {
      code: [
        'const PARTS = ["aaaaaaaaaaaaaaaaaa"] as const;',
        'const X = new RegExp(PARTS.join("|"));',
      ].join("\n"),
      errors: [{ line: 1, messageId: "longPiece" }],
      languageOptions: { parser: tseslint.parser },
      name: "a piece of a named array under TypeScript's as const",
      options: SHORT,
      output: null,
    },
    {
      code: [
        'const o = { pathPattern: "aaaaaaaaaaaaaaaaaa" };',
        'const p = { "keyPattern": "aaaaaaaaaaaaaaaaaa" };',
        'const q = { ["argsIgnorePattern"]: "aaaaaaaaaaaaaaaaaa" };',
        'const r = { elementPattern: ["aaaaaaaaaaaaaaaaaa"].join("|") };',
      ].join("\n"),
      errors: [
        { line: 1, messageId: "longPiece" },
        { line: 2, messageId: "longPiece" },
        { line: 3, messageId: "longPiece" },
        { line: 4, messageId: "longPiece" },
      ],
      name: "a camelCase Pattern key, as a name, a string or computed",
      options: SHORT,
      output: null,
    },
    {
      code: [
        "const P = String.raw`aaaaaaaaaaaaaaaaaa`;",
        "const o = { pathPattern: P };",
      ].join("\n"),
      errors: [{ line: 1, messageId: "longPiece" }],
      name: "a named String.raw piece a Pattern key reads",
      options: SHORT,
      output: null,
    },
    {
      code: [
        "const A = `aaaaaaaaaaaaaaaaaa${x}bbbbbbbbbbbbbbbbbb`;",
        "const X = new RegExp(A);",
      ].join("\n"),
      errors: [
        { column: 11, line: 1, messageId: "longPiece" },
        { column: 33, line: 1, messageId: "longPiece" },
      ],
      name: "each piece of a named template, reported once",
      options: SHORT,
      output: null,
    },
    {
      code: [
        'const o = { elementNamePattern: ["aaaaaaaaaaaaaaaaaa"] };',
        "const p = {",
        '  elementNamePattern: { flags: "i", pattern: "aaaaaaaaaaaaaaaaaa" },',
        "};",
        "const q = {",
        '  elementNamePattern: [{ pattern: "aaaaaaaaaaaaaaaaaa" }],',
        "};",
      ].join("\n"),
      errors: [
        { line: 1, messageId: "longPiece" },
        { line: 3, messageId: "longPiece" },
        { line: 6, messageId: "longPiece" },
      ],
      name: "a Pattern key's array, and perfectionist's { pattern, flags }",
      options: SHORT,
      output: null,
    },
    {
      code: "class O { static idPattern = String.raw`aaaa`; }",
      errors: [{ messageId: "longPiece" }],
      name: "a class field keyed by Pattern, measured with its field",
      options: SHORT,
      output: null,
    },
    {
      code: [
        `const D = String.raw\`${"a".repeat(64)}\`;`,
        "const X = new RegExp(D);",
      ].join("\n"),
      errors: [
        {
          data: { column: "86", max: "80" },
          line: 1,
          messageId: "longPiece",
        },
      ],
      name: "a named template Prettier keeps after its `=`, measured whole",
      output: null,
    },
    {
      code: [
        'const P = c ? ["aaaaaaaaaaaaaaaaaa"] : ["b"];',
        'const X = new RegExp(P.join("|"));',
        'const Q = ["aaaaaaaaaaaaaaaaaa"];',
        'const Y = new RegExp([...Q, "b"].join("|"));',
      ].join("\n"),
      errors: [
        { line: 1, messageId: "longPiece" },
        { line: 3, messageId: "longPiece" },
      ],
      name: "a named array in a conditional's branch, or spread in another",
      options: SHORT,
      output: null,
    },
    {
      code: [
        'const A = "aaaaaaaaaaaaaaaaaa";',
        "const V = c ? [A] : A;",
        "const X = new RegExp(V);",
        'const P = ["aaaaaaaaaaaaaaaaaa"];',
        'const Y = new RegExp(P?.join("|"));',
      ].join("\n"),
      errors: [
        { line: 1, messageId: "longPiece" },
        { line: 4, messageId: "longPiece" },
      ],
      name: "a name read as an array and as text, and an optional join",
      options: SHORT,
      output: null,
    },
    {
      code: 'class O { static accessor idPattern = "aaaaaaaaaaaaaaaaaa"; }',
      errors: [{ messageId: "longPiece" }],
      languageOptions: { parser: tseslint.parser },
      name: "an accessor field keyed by Pattern",
      options: SHORT,
      output: null,
    },
    {
      code: [
        `const o = { a: [1], pathPattern: "${"a".repeat(75)}" };`,
        "const p = {",
        "  pathPattern:",
        `    "${"a".repeat(76)}",`,
        "};",
      ].join("\n"),
      errors: [
        { data: { column: "82", max: "80" }, line: 4, messageId: "longPiece" },
      ],
      name: "a Pattern key's string past its key, but not an unbroken object",
      output: null,
    },
    {
      code: [
        "const PIECE =",
        `  String.raw\`${"a".repeat(56)}\`;`,
        "const X = new RegExp(PIECE);",
      ].join("\n"),
      errors: [
        { data: { column: "82", max: "80" }, line: 2, messageId: "longPiece" },
      ],
      name: "a const broken before its template, which Prettier joins back",
      output: null,
    },
    {
      code: [
        "const o = {",
        `  elementNamePattern: [{ pattern: "${"a".repeat(71)}" }],`,
        `  ignoreURLPattern: "${"a".repeat(77)}",`,
        "};",
      ].join("\n"),
      errors: [
        { data: { column: "99", max: "80" }, line: 3, messageId: "longPiece" },
      ],
      name: "an acronym before Pattern, but not brackets Prettier would break",
      output: null,
    },
    {
      code: [
        "const o = {",
        "  pathPattern:",
        `    String.raw\`${"a".repeat(55)}\`,`,
        "};",
      ].join("\n"),
      errors: [
        { data: { column: "82", max: "80" }, line: 3, messageId: "longPiece" },
      ],
      name: "a Pattern key's template, which Prettier joins onto its key",
      output: null,
    },
    {
      code: [
        "type P = { pattern: string };",
        "const o = {",
        '  aPattern: [{ pattern: "aaaaaaaaaaaaaaaaaa" }] as const,',
        '  bPattern: { pattern: "aaaaaaaaaaaaaaaaaa" } satisfies P,',
        "};",
      ].join("\n"),
      errors: [
        { line: 3, messageId: "longPiece" },
        { line: 4, messageId: "longPiece" },
      ],
      languageOptions: { parser: tseslint.parser },
      name: "a { pattern } object or its array, under as const or satisfies",
      options: SHORT,
      output: null,
    },
  ],
  valid: [
    {
      code: `/${"a".repeat(77)}/u.test(s);`,
      name: "a literal that ends at column 80, the code after it past it",
    },
    {
      code: `/${"😀".repeat(17)}/u.test(s);`,
      name: "astral characters at the limit, though UTF-16 runs past it",
      options: SHORT,
    },
    {
      code: "const X = check(aaaaaaaaaaaaaaaaaaaaaaaa, /bbbb|cccc/);",
      name: "a short literal on a long line, which Prettier will wrap",
      options: SHORT,
    },
    {
      code: "const X = `a${y}b`;",
      name: "a short template, whose pieces all end within the limit",
      options: SHORT,
    },
    {
      code: "function f(s) { return /bbbb|cccc/.test(s); }",
      name: "a literal after a brace, which moves with its return statement",
      options: SHORT,
    },
    {
      code: 'var X = globalThis.RegExp("aaaaaaaaaaaaaaaa" + y);',
      languageOptions: { ecmaVersion: 5, sourceType: "script" },
      name: "globalThis under ES5, which declares no such global",
      options: TINY,
    },
    {
      code: `const X = "${"a".repeat(90)}";`,
      name: "a long string outside any RegExp call",
    },
    {
      code: 'const X = new RegExp(escape("aaaaaaaaaaaaaaaaaaaa"));',
      name: "a string inside another call",
      options: SHORT,
    },
    {
      code: 'function f(RegExp) { return new RegExp("aaaaaaaaaaaaaa"); }',
      name: "a shadowed RegExp",
      options: SHORT,
    },
    {
      code: "const X = new RegExp(tag`aaaaaaaaaaaaaaaaaaaa`);",
      name: "a template under a tag other than String.raw",
      options: SHORT,
    },
    {
      code: "const String = {}; new RegExp(String.raw`aaaaaaaaaaaa`);",
      name: "String.raw under a shadowed String",
      options: SHORT,
    },
    {
      code: "const X = new RegExp(); const Y = new RegExp(...parts);",
      name: "no arguments, and a spread one",
      options: SHORT,
    },
    {
      code: 'const X = window.RegExp("aaaaaaaaaaaaaaaaaaaa");',
      name: "another object's RegExp",
      options: SHORT,
    },
    {
      code: 'const X = globalThis["RegExp"]("aaaaaaaaaaaaaaaaaa");',
      name: "a computed globalThis member",
      options: SHORT,
    },
    {
      code: 'const X = new RegExp(("aaaaaaaaaaaaaaaaaaaa" in y).toString());',
      name: "a string that's an operand of another operator",
      options: SHORT,
    },
    {
      code: 'const X = new RegExp("aaaaaaaaaaaaaaaaa" ? y : z);',
      name: "a string that's a conditional's test",
      options: SHORT,
    },
    {
      code: [
        'const W = new RegExp(["aaaaaaaaaaaaaaaaa"]);',
        'const X = new RegExp(["aaaaaaaaaaaaaaaaa"].map(f));',
        'const Y = new RegExp(["aaaaaaaaaaaaaaaaa"][join]());',
        'const Z = new RegExp(["aaaaaaaaaaaaaaaaa"].join);',
      ].join("\n"),
      name: "an array that isn't joined, or whose join isn't called",
      options: SHORT,
    },
    {
      code: 'const X = new RegExp("aaaaaaaaaaaaaaaaaaaaaaaa" && y);',
      name: "a string on the left of `&&`, which is never the pattern",
      options: TINY,
    },
    {
      code: 'const X = ["aaaaaaaaaaaaaaaaaaaaaaaaa"].join("|");',
      name: "a joined array outside any RegExp call",
      options: SHORT,
    },
    {
      code: 'const X = new RegExp(f("aaaaaaaaaaaaaaaaa"), "g");',
      name: "a RegExp call's flags, and a string past its source",
      options: SHORT,
    },
    {
      code: [
        'let A = "aaaaaaaaaaaaaaaaaa";',
        "const X = new RegExp(A);",
        'const [B] = ["aaaaaaaaaaaaaaaaaa"];',
        "const Y = new RegExp(B);",
      ].join("\n"),
      name: "a let, and a destructured name, which aren't followed",
      options: SHORT,
    },
    {
      code: ['const A = B + "aaaaaaaaaaaaaaaaaa";', 'const B = A + "b";'].join(
        "\n"
      ),
      name: "names that read each other, but no RegExp call",
      options: SHORT,
    },
    {
      code: [
        'const o = { pattern: "aaaaaaaaaaaaaaaaaa" };',
        'const p = { Pattern: "aaaaaaaaaaaaaaaaaa" };',
        'const q = { [pathPattern]: "aaaaaaaaaaaaaaaaaa" };',
        'const r = { 1: "aaaaaaaaaaaaaaaaaa" };',
        'const s = { "aaaaaaaaaaaaaaaPattern": 1 };',
      ].join("\n"),
      name: "a bare pattern key, a computed name, a number, and a key itself",
      options: SHORT,
    },
    {
      code: [
        'const o = { text: "aaaaaaaaaaaaaaaaaa" };',
        'const p = { text: String.raw`{"a":"b\\\\c","dddddd":[]}` };',
        'const A = "aaaaaaaaaaaaaaaaaa";',
        "console.log(A);",
      ].join("\n"),
      name: "long text that never reaches regex text",
      options: SHORT,
    },
    {
      code: [
        "function f(String) {",
        "  return { pathPattern: String.raw`aaaaaaaaaaaaaaaaaa` };",
        "}",
      ].join("\n"),
      name: "String.raw under a shadowed String, under a Pattern key",
      options: SHORT,
    },
    {
      code: [
        'const o = { elementName: { pattern: "aaaaaaaaaaaaaaaaaa" } };',
        'const p = { elementName: [{ pattern: "aaaaaaaaaaaaaaaaaa" }] };',
        'const P = ["aaaaaaaaaaaaaaaaaa"];',
        "const X = new RegExp(...P);",
        'const Y = new RegExp((["aaaaaaaaaaaaaaaaaa"] ? a : b).join("|"));',
      ].join("\n"),
      name: "a { pattern } off a Pattern key, a spread call and an array test",
      options: SHORT,
    },
    {
      code: [
        "const o = {",
        `  pathPattern: "${"a".repeat(74)}",`,
        "};",
        `const p = { pathPattern: "${"a".repeat(74)}" };`,
      ].join("\n"),
      name: "a Pattern key's string that fits once Prettier breaks after `:`",
    },
    {
      code: [
        "const PIECE =",
        `  String.raw\`${"a".repeat(54)}\`;`,
        "const o = {",
        `  elementNamePattern: [{ pattern: "${"a".repeat(70)}" }],`,
        "};",
        "const X = new RegExp(PIECE);",
      ].join("\n"),
      name: "a joined const and a key two brackets deep, each ending at 80",
    },
    {
      code: [
        "class A {",
        "  @Input()",
        `  fooPattern = String.raw\`${"a".repeat(53)}\`;`,
        "}",
        "const P = // why",
        `  String.raw\`${"a".repeat(66)}\`;`,
        "const X = new RegExp(P);",
      ].join("\n"),
      languageOptions: { parser: tseslint.parser },
      name: "a decorator, or a comment, that Prettier keeps on its own line",
    },
    {
      code: [
        `const o = { "${"a".repeat(80)}": 1 };`,
        `const p = { [\`${"a".repeat(80)}\`]: 1 };`,
      ].join("\n"),
      name: "a long string or template that's a key, not a value",
    },
  ],
});

describe("max-regex-length's fix", () => {
  test.each(
    FIXED_ROWS.map(({ name, ...row }) => ({ ...row, description: name }))
  )("keeps the source and flags of $description", ({ code, output }) => {
    // Given - the code before and after the fix, each binding `X`

    // When - both are run, each in a context of its own
    const original = runInNewContext(`${code}\nX;`) as RegExp;
    const fixed = runInNewContext(`${output}\nX;`) as RegExp;

    // Then - the fixed regex is the same pattern with the same flags
    expect(original.source).not.toBe("");
    expect(fixed.source).toBe(original.source);
    expect(fixed.flags).toBe(original.flags);
  });
});

describe("max-regex-length's meta", () => {
  test("is a suggestion, since a long regex works as written", () => {
    // Given - the rule

    // When - its type is read
    const { type } = MAX_REGEX_LENGTH.meta;

    // Then - it's a suggestion, not a problem or layout
    expect(type).toBe("suggestion");
  });
});
