import { Linter } from "eslint";
import { readdirSync } from "node:fs";
import path from "node:path";
import * as prettier from "prettier";
import tseslint from "typescript-eslint";
import { describe, expect, test } from "vitest";

import { MAX_REGEX_LENGTH } from "../src/max-regex-length.ts";

/*
 * Runs `jj-kit/max-regex-length` and Prettier over one corpus of regex
 * positions, so the rule's measure can't drift from where Prettier leaves a
 * regex.
 *
 * - Each context holds a regex, or a regex's string, whose length is swept
 *   past the limit, and Prettier, with the kit's own config, says where it
 *   ends once formatted.
 *
 * - On formatted code, Prettier's own output, the rule must report exactly
 *   the regexes Prettier leaves past 80 columns.
 *
 * - On unformatted code, which `pnpm lint:fix` and the pre-commit hook lint
 *   before Prettier runs, the rule must never report a regex Prettier leaves
 *   within 80, since its fix would rewrite it; one it misses there is
 *   reported once the file is formatted.
 *
 * - The corpus is split across `src/max-regex-length.prettier.<k>.test.ts`,
 *   each running one slice, since Vitest runs a file in one worker and the
 *   whole corpus in one file was the suite's slowest by far.
 */

/** One place a regex can sit, and the file it's in. */
type Context = {
  /**
   * The code: `@R` is a regex literal, and `@S` a string's or template's
   * regex text, inside the quotes or backticks the code gives it.
   */
  code: string;

  /** Names the context, for the test's title. */
  description: string;

  /** Whether the code is TSX, linted and formatted as a `.tsx` file. */
  isTsx?: boolean;
};

/** One unformatted or formatted copy of a context, and its name. */
type Form = {
  /** The copy's code. */
  code: string;

  /** What the copy is, such as `formatted`. */
  name: string;
};

/**
 * How many slice files the corpus is split across: CI's runner has four
 * cores, and Vitest gives each file one worker.
 */
const SLICE_COUNT = 4;

/** A slice file's name, which holds its slice's number, with no leading 0. */
const SLICE_FILE =
  /^max-regex-length\.prettier\.(?<slice>[1-9]\d*)\.test\.ts$/u;

/** The folder the slice files are in, and the corpus files are named in. */
const SRC = path.join(import.meta.dirname, "..", "src");

/** The column a regex may end at: the rule's default, Prettier's width. */
const MAX = 80;

/** The shortest and longest regex text each context is swept over. */
const LENGTHS = { longest: 90, shortest: 36 };

/**
 * How long each context's test may take, in milliseconds.
 *
 * - Each test formats and lints its context at every length in `LENGTHS`,
 *   under a second and a half alone, but several `pnpm check` runs at once
 *   pushed one past Vitest's 5-second default, at 6 seconds.
 *
 * - Its time grows in step with the load on the machine, so this allows ten
 *   times the slowest run seen.
 *
 * - It's the 60 seconds the kit's other slow tests allow, such as
 *   `jj-kit-tsconfig`'s tsc runs, timed out by the same load.
 */
const TIMEOUT = 60_000;

/** How far the hanging form indents a continuation line past Prettier. */
const HANGING_INDENT = " ".repeat(8);

/** The parents whose children are statements, each on a line of its own. */
const STATEMENT_PARENTS: ReadonlySet<string> = new Set([
  "BlockStatement",
  "ClassBody",
  "Program",
  "StaticBlock",
  "SwitchCase",
]);

/** Lints the fixtures with the rule alone. */
const LINTER = new Linter({ configType: "flat" });

/** A config that turns on the rule alone, for TypeScript and TSX. */
const LINT_CONFIG: Linter.Config[] = [
  {
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: { parser: tseslint.parser },
    plugins: {
      "jj-kit": { rules: { "max-regex-length": MAX_REGEX_LENGTH } },
    },
    rules: { "jj-kit/max-regex-length": "error" },
  },
];

/** A config that parses TypeScript and TSX, with no rules. */
const PARSE_CONFIG: Linter.Config[] = [
  {
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: { parser: tseslint.parser },
  },
];

/** The corpus: every place Prettier lays a regex out differently. */
const CONTEXTS: Context[] = [
  { code: "const X = @R;", description: "a const's value" },
  { code: "export const X = @R;", description: "an exported const's value" },
  { code: "const X: RegExp = @R;", description: "a typed const's value" },
  { code: "let X; X = @R;", description: "an assignment's value" },
  { code: "let X; X ||= @R;", description: "a logical assignment's value" },
  { code: "function f() { return @R; }", description: "after return" },
  {
    code: "function f() { if (x) { return @R; } }",
    description: "after return, two blocks deep",
  },
  { code: "if (x) return @R;", description: "after return in an if's body" },
  {
    code: "function f() { return @R.test(v) && other; }",
    description: "a binary's first operand after return",
  },
  { code: "function f() { throw @R; }", description: "after throw" },
  { code: "export default @R;", description: "after export default" },
  { code: "export = @R;", description: "after export =" },
  { code: "const X = () => @R;", description: "an arrow's body" },
  {
    code: "const X = (value: string) => @R.test(value);",
    description: "an arrow's body, called",
  },
  { code: "export default () => @R;", description: "an exported arrow's body" },
  { code: "const X = { k: @R };", description: "a short key's value" },
  {
    code: "const X = { a: 1, key: @R };",
    description: "a 3-column key's value",
  },
  { code: "const X = { abcd: @R };", description: "a 4-column key's value" },
  { code: "const X = { abcde: @R };", description: "a 5-column key's value" },
  { code: "const X = { 'a-b': @R };", description: "a quoted key's value" },
  { code: "const X = { [k]: @R };", description: "a computed key's value" },
  {
    code: "const X = { abcd: @R.test(v) || other };",
    description: "a short key's binary value",
  },
  {
    code: "const X = { longerKeyName: @R };",
    description: "a long key's value",
  },
  {
    code: "const X = { outer: { inner: @R } };",
    description: "a nested object's value",
  },
  {
    code: "const X = { a: { longerKeyName: @R } };",
    description: "a nested long key's value",
  },
  { code: "const X = flagValue && @R;", description: "after &&" },
  { code: "const X = flagValue || @R;", description: "after ||" },
  { code: "const X = flagValue ?? @R;", description: "after ??" },
  { code: "const X = prefix + @R;", description: "after +" },
  {
    code: 'const X = new RegExp("a" + "@S" + "b");',
    description: "the middle of a + chain in a RegExp call",
  },
  {
    code: 'const X = new RegExp("a" + (b || "@S"));',
    description: "a parenthesized binary in a + chain",
  },
  { code: "const X = key in @R;", description: "after in" },
  {
    code: "const X = count * @R.source.length;",
    description: "after *",
  },
  { code: "const X = cond ? @R : other;", description: "a ternary's ? branch" },
  { code: "const X = cond ? other : @R;", description: "a ternary's : branch" },
  { code: "const X = a ? b : c ? @R : d;", description: "a nested ternary" },
  { code: "call(@R);", description: "a call's only argument" },
  { code: "call(argumentOne, @R);", description: "a call's last argument" },
  {
    code: "call(argumentOne, @R, argumentTwo);",
    description: "a call's middle argument",
  },
  {
    code: 'const X = text.replace(@R, "");',
    description: "a method's argument",
  },
  {
    code: "const X = some.thing.other(@R);",
    description: "a member chain's argument",
  },
  {
    code: 'const X = text.replace(@R, "").trim();',
    description: "a broken member chain's argument",
  },
  { code: "outer(inner(@R));", description: "a nested call's argument" },
  { code: "call(flagValue && @R);", description: "after && in an argument" },
  {
    code: "call(cond ? @R : other);",
    description: "a ternary's branch in an argument",
  },
  { code: "const X = @R.test(value);", description: "a method's object" },
  {
    code: "if (@R.test(value)) { run(); }",
    description: "an if's test",
  },
  {
    code: "if (value.match(@R)) { run(); }",
    description: "an argument in an if's test",
  },
  {
    code: "while (@R.test(value)) { run(); }",
    description: "a while's test",
  },
  {
    code: "do { run(); } while (@R.test(value));",
    description: "a do-while's test",
  },
  {
    code: "for (let i = 0; @R.test(value); i++) { run(); }",
    description: "a for's test",
  },
  {
    code: "switch (@R.exec(value)?.[0]) { default: run(); }",
    description: "a switch's head",
  },
  {
    code: "function f() { if (a) run(); else return @R; }",
    description: "after return in an else that isn't a block",
  },
  {
    code: "const X = () => flagValue && @R;",
    description: "after && in an arrow's body",
  },
  { code: "const X = !@R.test(value);", description: "after !" },
  { code: "const X = [@R];", description: "an array's only element" },
  {
    code: "const X = [first, @R, last];",
    description: "an array's middle element",
  },
  { code: "const X = [...a, @R];", description: "after a spread" },
  { code: "call([@R]);", description: "an array in an argument" },
  { code: "call({ key: @R });", description: "an object in an argument" },
  {
    code: "call(first, { key: @R });",
    description: "an object in a last argument",
  },
  {
    code: "call({ longerKeyName: @R });",
    description: "a long key in an argument",
  },
  {
    code: "items.filter((item) => @R.test(item));",
    description: "a called arrow's body in an argument",
  },
  {
    code: "items.map((item) => @R);",
    description: "an arrow's body in an argument",
  },
  {
    code: "const X = () => call(@R);",
    description: "a call in an arrow's body",
  },
  {
    code: "items.forEach((item) => { run(item); return @R; });",
    description: "after return in a hugged callback",
  },
  {
    code: "call(first, (item) => { return @R; }, last);",
    description: "after return in a callback that isn't hugged",
  },
  { code: "class C { field = @R; }", description: "a class field's value" },
  { code: "class C { k = @R; }", description: "a short class field's value" },
  {
    code: "class C { static field = @R; }",
    description: "a static field's value",
  },
  {
    code: "class C { @dec() field = @R; }",
    description: "a decorated field's value",
  },
  {
    code: "class C { static { x = @R; } }",
    description: "an assignment in a static block",
  },
  {
    code: "class C { constructor(private readonly re = @R) {} }",
    description: "a parameter property's default",
  },
  {
    code: "function f(x = @R) { return x; }",
    description: "a parameter's default",
  },
  {
    code: "function f(first: string, { a = @R }) { return a; }",
    description: "a destructured parameter's default",
  },
  { code: "const { a = @R } = obj;", description: "a destructuring's default" },
  {
    code: "const [a = @R] = list;",
    description: "an array destructuring's default",
  },
  {
    code: "const { alpha, beta = 1, gamma } = @R.exec(text);",
    description: "after a destructuring Prettier may break",
  },
  { code: "const X = `${@R}`;", description: "a template's substitution" },
  {
    code: "const X = `prefix text ${@R} suffix`;",
    description: "a substitution after text",
  },
  {
    code: "const X = String.raw`${@R}`;",
    description: "a tagged template's substitution",
  },
  {
    code: "const X = `${`${@R}`}`;",
    description: "a nested template's substitution",
  },
  {
    code: 'const X = `${text.replace(@R, "")}`;',
    description: "a call in a substitution",
  },
  { code: "call(`${@R}`);", description: "a substitution in an argument" },
  { code: "const X = (@R);", description: "inside parentheses" },
  { code: "const X = (@R)!;", description: "inside parentheses, non-null" },
  { code: "const X = (a, @R);", description: "a sequence's second item" },
  {
    code: "const X = (a || @R).source;",
    description: "a binary's operand before a member",
  },
  { code: "const X = !(a || @R);", description: "a binary's operand after !" },
  { code: "(a || @R)();", description: "a binary's operand in a callee" },
  {
    code: "const X = typeof (a || @R);",
    description: "a binary's operand after typeof",
  },
  {
    code: 'const X = cond ? text.replace(@R, "") : text;',
    description: "a call in a ternary's branch",
  },
  { code: "const X = @R, Y = 2;", description: "the first of two declarators" },
  {
    code: "const X = 1, Y = @R;",
    description: "the second of two declarators",
  },
  {
    code: "for (let i = @R, j = 0; i; ) { run(); }",
    description: "the first of two declarators in a for's head",
  },
  { code: "call(x = @R);", description: "an assignment in an argument" },
  {
    code: "const X = () => `${@R}`;",
    description: "a template as an arrow's body",
  },
  { code: "const X = ! @R.test(value);", description: "after a spaced !" },
  {
    code: "const X = cond ? a || @R : y;",
    description: "a binary in a ternary's ? branch",
  },
  {
    code: "const X = cond ? x : a || @R;",
    description: "a binary in a ternary's : branch",
  },
  {
    code: "const X = cond ? (a || @R) : y;",
    description: "a parenthesized binary in a ternary's branch",
  },
  {
    code: "const X = count > (a || @R).source.length;",
    description: "a parenthesized binary after >",
  },
  {
    code: "const X = f<RegExp>(@R);",
    description: "a call with type arguments",
  },
  {
    code: "const X = { abcd : @R };",
    description: "a key with a spaced colon",
  },
  {
    code: "const X = `${ async (v: string) => @R.test(v) }`;",
    description: "an async arrow in a substitution",
  },
  {
    code: "const X = `${ ! (a || b)(@R) }`;",
    description: "a spaced ! before a grouping paren",
  },
  {
    code: "const X = `${ (v : string) => @R }`;",
    description: "a spaced type annotation's colon",
  },
  {
    code: "const X = `${ <T,>(v: T) => @R }`;",
    description: "a generic arrow in a substitution",
    isTsx: true,
  },
  {
    code: "const X = new Foo (@R);",
    description: "a spaced new's arguments",
  },
  {
    code: "const X = `${ (a || b) (@R) }`;",
    description: "a spaced call of a parenthesized callee",
  },
  {
    code: "const X = `${ import (@R) }`;",
    description: "a spaced dynamic import",
  },
  {
    code: "const X = `${ import(a, (b, @R)) }`;",
    description: "a sequence in an import's second argument",
  },
  {
    code: 'const X = `${ text . replace ( @R, "") }`;',
    description: "a call with a spaced paren in a substitution",
  },
  { code: "const X = - @R.source.length;", description: "after a spaced -" },
  {
    code: "const X = [ ... @R.source ];",
    description: "after a spaced spread",
  },
  {
    code: 'const X = `${ text . replace( @R, "") }`;',
    description: "a spaced call in a substitution",
  },
  { code: "const X = @R satisfies RegExp;", description: "before satisfies" },
  { code: "const X = @R as RegExp;", description: "before as" },
  { code: "const X = <RegExp>@R;", description: "after a type assertion" },
  { code: "const X = new RegExp(@R);", description: "a RegExp call's literal" },
  { code: "const X = @R; // note", description: "before a line comment" },
  {
    code: "const X = /** @type {RegExp} */ (@R);",
    description: "after a JSDoc type cast",
  },
  {
    code: "call(/* why */ @R);",
    description: "after a block comment in an argument",
  },
  {
    code: "async function f() { await @R; }",
    description: "after await",
  },
  { code: "function* f() { yield @R; }", description: "after yield" },
  {
    code: "switch (x) { case 1: return @R; }",
    description: "after return in a case",
  },
  { code: "switch (x) { case @R: run(); }", description: "a case's test" },
  {
    code: "const X = { m() { return @R; } };",
    description: "after return in a method",
  },
  {
    code: "const X = () => { return @R; };",
    description: "after return in an arrow's block",
  },
  {
    code: "for (const ch of @R.source) { run(ch); }",
    description: "a for-of's iterable",
  },
  {
    code: "enum E { A = @R.source.length }",
    description: "an enum member's value",
  },
  {
    code: "run(); @R.test(v);",
    description: "a statement after another on its line",
  },
  {
    code: "if (a) { run(); } @R.test(v);",
    description: "a statement after a block on its line",
  },
  {
    code: "const X: Record<string, RegExp> = { key: @R };",
    description: "a typed object's value",
  },
  {
    code: "const X = <C pattern={@R} />;",
    description: "a JSX attribute's value",
    isTsx: true,
  },
  {
    code: "const X = <C options={{ key: @R }} />;",
    description: "an object in a JSX attribute",
    isTsx: true,
  },
  {
    code: "const X = <div>{@R.source}</div>;",
    description: "a JSX child",
    isTsx: true,
  },
  {
    code: 'const X = new RegExp("@S");',
    description: "a RegExp call's string",
  },
  {
    code: 'const X = new RegExp("@S", "u");',
    description: "a RegExp call's string, with flags",
  },
  {
    code: 'const X = RegExp("@S");',
    description: "a RegExp call's string, without new",
  },
  {
    code: "const X = new RegExp(String.raw`@S`);",
    description: "a RegExp call's String.raw",
  },
  {
    code: 'const X = new RegExp(`@S`, "u");',
    description: "a RegExp call's template",
  },
  {
    code: 'const X = new RegExp("a" + "@S");',
    description: "a concatenated string in a RegExp call",
  },
  {
    code: 'const X = new RegExp([String.raw`@S`, String.raw`b`].join("|"));',
    description: "a piece of the fix's own output",
  },
  {
    code: 'call(new RegExp("@S"));',
    description: "a RegExp call's string in an argument",
  },
  {
    code: "const PIECE = String.raw`@S`; const X = new RegExp(PIECE);",
    description: "a named String.raw piece",
  },
  {
    code: 'const PIECE = "@S"; const X = new RegExp(PIECE);',
    description: "a named string piece",
  },
  { code: 'const X = { pathPattern: "@S" };', description: "a Pattern key" },
  {
    code: 'const X = { a: { pathPattern: "@S" } };',
    description: "a nested Pattern key",
  },
  {
    code: 'const X = { pathPattern: cond ? "@S" : "b" };',
    description: "a ternary under a Pattern key",
  },
  {
    code: 'const X = { pathPattern: "a" + "@S" };',
    description: "a concatenation under a Pattern key",
  },
  {
    code: 'const X = { pathPattern: "@S" as const };',
    description: "a Pattern key's string as const",
  },
  {
    code: 'call({ pathPattern: "@S" });',
    description: "a Pattern key in an argument",
  },
  {
    code: 'call(first, { pathPattern: "@S" });',
    description: "a Pattern key in a last argument",
  },
  {
    code: 'const X = [{ pathPattern: "@S" }];',
    description: "a Pattern key in an array",
  },
  {
    code: 'const X = <C options={{ pathPattern: "@S" }} />;',
    description: "a Pattern key in a JSX attribute",
    isTsx: true,
  },
];

/**
 * Runs one slice of the corpus: every context whose index, modulo
 * `SLICE_COUNT`, is the slice's number less one, so each slice mixes the
 * corpus's kinds and a new context needs no new file.
 *
 * @param file - the slice file's path, `import.meta.filename`, whose name
 *   holds the slice's number.
 */
export function testSlice(file: string): void {
  const slice = sliceOf(file);

  if (slice === undefined || slice > SLICE_COUNT) {
    throw new Error(
      `${file} isn't a slice file: name it max-regex-length.prettier.<k>.test.ts, with <k> from 1 to ${SLICE_COUNT}`
    );
  }

  const title = `max-regex-length against Prettier, slice ${slice} of ${SLICE_COUNT}`;

  describe(title, { timeout: TIMEOUT }, () => {
    test("each slice has its own file", () => {
      // Given - the slice files beside this one
      const slices = readdirSync(SRC)
        .map((name) => sliceOf(name))
        .filter((number) => number !== undefined)
        .toSorted((a, b) => a - b);

      // Then - one per slice, so no context goes unrun
      expect(slices).toEqual(
        Array.from({ length: SLICE_COUNT }, (_, index) => index + 1)
      );
    });

    test.each(CONTEXTS.filter((_, index) => index % SLICE_COUNT === slice - 1))(
      "$description",
      async (context) => {
        // Given - the context at each length, formatted by the kit's own config
        const filePath = path.join(
          SRC,
          context.isTsx === true ? "corpus.tsx" : "corpus.ts"
        );
        const options = await prettier.resolveConfig(filePath);
        const disagreements: string[] = [];

        for (
          let length = LENGTHS.shortest;
          length <= LENGTHS.longest;
          length += 1
        ) {
          const { code, needle } = fill({ context, length });
          const formatted = await prettier.format(code, {
            ...options,
            filepath: filePath,
          });
          const end = endIn({ code: formatted, needle });

          expect(end, `${context.description} at ${length}`).toBeDefined();

          const isPast = (end ?? 0) > MAX;
          const forms: Form[] = [
            { code: formatted, name: "formatted" },
            { code, name: "one line" },
            {
              code: joinStatement({ code: formatted, filePath, needle }),
              name: "joined",
            },
            { code: hang(formatted), name: "hanging" },
            { code: widen(formatted), name: "four-space" },
          ];

          // When - the rule lints each form
          for (const form of forms) {
            const isReported = reports({ code: form.code, filePath });
            const isWrong =
              form.name === "formatted"
                ? isReported !== isPast
                : isReported && !isPast;

            if (isWrong) {
              disagreements.push(
                `${form.name} at ${length}: rule ${isReported ? "reports" : "passes"}, Prettier ends at ${end}`
              );
            }
          }
        }

        // Then - formatted code agrees, and no form reports what Prettier fits
        expect(disagreements).toEqual([]);
      }
    );
  });
}

/**
 * Reads where a piece ends in formatted code, in code points from its line's
 * start, as the rule counts.
 *
 * @returns the column, or `undefined` when the text isn't found.
 */
function endIn({
  code,
  needle,
}: {
  /** The formatted code. */
  code: string;

  /** The piece's text, through its end. */
  needle: string;
}): number | undefined {
  const index = code.indexOf(needle);

  if (index === -1) {
    return undefined;
  }

  const end = index + needle.length;

  return Array.from(code.slice(code.lastIndexOf("\n", end - 1) + 1, end))
    .length;
}

/**
 * Builds a context's regex or regex text at a length, and the text Prettier's
 * output is searched for, which ends where the rule measures the piece to.
 *
 * @returns the code and the text to find in it.
 */
function fill({
  context: { code },
  length,
}: {
  /** The context. */
  context: Context;

  /** How long the regex's text is. */
  length: number;
}): { code: string; needle: string } {
  const text = `Q${"a".repeat(length - 3)}|z`;

  if (code.includes("@R")) {
    const regex = `/${text}/u`;

    return { code: code.replace("@R", regex), needle: regex };
  }

  const after = code[code.indexOf("@S") + "@S".length] ?? "";

  return { code: code.replace("@S", text), needle: text + after };
}

/**
 * Indents each line after a statement's first further than Prettier does, as
 * a hanging indent written by hand lines up under an opening bracket.
 *
 * @param code - the formatted code.
 * @returns the code with each continuation line indented further.
 */
function hang(code: string): string {
  return code
    .split("\n")
    .map((line, index, lines) =>
      index > 0 &&
      /^\s/u.test(line) &&
      !/[;{]\s*$/u.test(lines[index - 1] ?? "")
        ? HANGING_INDENT + line
        : line
    )
    .join("\n");
}

/**
 * Joins the statement or class member that holds a piece back onto one line
 * at its formatted indent, as an author writes it before Prettier runs.
 *
 * @returns the code with that statement on one line.
 */
function joinStatement({
  code,
  filePath,
  needle,
}: {
  /** The formatted code. */
  code: string;

  /** The file's name, whose extension picks TSX. */
  filePath: string;

  /** The piece's text. */
  needle: string;
}): string {
  const index = code.indexOf(needle);
  const parser = new Linter({ configType: "flat" });

  parser.verify(code, PARSE_CONFIG, filePath);

  const { ast } = parser.getSourceCode();
  let range: [number, number] = [index, index];

  /**
   * Walks the tree, keeping the innermost statement around the piece.
   *
   * @param node - the node to walk.
   * @param parentType - its parent's type.
   */
  function walk(node: unknown, parentType: string): void {
    if (typeof node !== "object" || node === null || !("type" in node)) {
      return;
    }

    const { range: [start, end] = [0, 0], type } = node as {
      range?: [number, number];
      type: string;
    };

    if (start > index || end < index + needle.length) {
      return;
    }

    if (STATEMENT_PARENTS.has(parentType)) {
      range = [start, end];
    }

    for (const [key, value] of Object.entries(node)) {
      if (key === "parent" || key === "tokens" || key === "comments") {
        continue;
      }

      for (const child of Array.isArray(value) ? value : [value]) {
        walk(child, type);
      }
    }
  }

  walk(ast, "");

  const [start, end] = range;
  const joined = code
    .slice(start, end)
    .replaceAll(/\n\s*/gu, " ")
    .replaceAll(/(?<=[([]) /gu, "")
    .replaceAll(/,? (?=[)\]])/gu, "")
    .replaceAll(/,? \}/gu, " }");

  return code.slice(0, start) + joined + code.slice(end);
}

/**
 * Reads whether the rule reports anything in some code.
 *
 * @returns `true` when it reports.
 */
function reports({
  code,
  filePath,
}: {
  /** The code. */
  code: string;

  /** The file's name, whose extension picks TSX. */
  filePath: string;
}): boolean {
  const messages = LINTER.verify(code, LINT_CONFIG, filePath);

  expect(messages.filter(({ fatal }) => fatal === true)).toEqual([]);

  return messages.length > 0;
}

/**
 * Reads a slice file's number from its name.
 *
 * @param file - the file's path or name.
 * @returns the number, or `undefined` when the name isn't a slice file's.
 */
function sliceOf(file: string): number | undefined {
  const slice = SLICE_FILE.exec(path.basename(file))?.groups?.slice;

  return slice === undefined ? undefined : Number(slice);
}

/**
 * Doubles each line's indent, as code written with four-space indents.
 *
 * @param code - the formatted code.
 * @returns the code with each indent doubled.
 */
function widen(code: string): string {
  return code.replaceAll(/^(?<indent> +)/gmu, "$<indent>$<indent>");
}
