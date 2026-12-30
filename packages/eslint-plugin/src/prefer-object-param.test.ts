import { RuleTester } from "eslint";
import tseslint from "typescript-eslint";
import { describe, test } from "vitest";

import { PREFER_OBJECT_PARAM } from "./prefer-object-param.ts";

/*
 * RuleTester calls `describe` and `it` itself, so hand it Vitest's.
 */
RuleTester.describe = describe;
RuleTester.it = test;
RuleTester.itOnly = test.only;

/** The rule's cases on ESLint's default parser, one Vitest test each. */
const RULE_TESTER = new RuleTester({
  languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
});

/** The same, on TypeScript's parser. */
const TYPESCRIPT_TESTER = new RuleTester({
  languageOptions: {
    parser: tseslint.parser,
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

/** The report for a function with two parameters. */
const TWO = [{ data: { count: "2" }, messageId: "params" }];

/** A declared function with two parameters, for the cases about its uses. */
const PAIR = "function f(a, b) { return a - b; }";

RULE_TESTER.run("prefer-object-param", PREFER_OBJECT_PARAM, {
  invalid: [
    {
      code: "function resize(width, height) {}",
      errors: [{ column: 10, endColumn: 16, line: 1, messageId: "params" }],
      name: "two parameters, the name underlined",
    },
    {
      code: "function resize(width, height, unit) {}",
      errors: [{ data: { count: "3" }, messageId: "params" }],
      name: "three parameters, counted",
    },
    ...[
      { code: "export function f(a, b) {}", name: "an exported function" },
      { code: "export default function f(a, b) {}", name: "a default export" },
      { code: "async function f(a, b) {}", name: "an async function" },
      { code: "function* f(a, b) {}", name: "a generator" },
      { code: "function f(a, b = 1) {}", name: "an optional parameter" },
      { code: "function f(a, ...rest) {}", name: "a rest parameter" },
      { code: "function f({ a }, b) {}", name: "an object, then another" },
      {
        code: "function f() { function g(a, b) {} g(1, 2); }",
        name: "a nested function",
      },
      { code: "const f = (a, b) => a;", name: "an arrow bound to a constant" },
      {
        code: "const f = function (a, b) {};",
        name: "a function expression bound to a constant",
      },
    ].map((row) => ({ ...row, errors: TWO })),
    ...[
      {
        code: "export default function (a, b) { use(a); }",
        name: "an anonymous default export, whose parameter is passed on",
      },
      {
        code: "export default (a, b) => a;",
        name: "an arrow that's the default export",
      },
    ].map((row) => ({
      ...row,
      errors: [{ column: 16, messageId: "params" }],
    })),
    ...[
      { code: "f(1, 2);", name: "a function that's called" },
      { code: "new f(1, 2);", name: "a function that's constructed" },
      { code: "export { f };", name: "a function exported by name" },
      { code: "export default f;", name: "a function exported as default" },
      { code: "use(f.name);", name: "a function whose member is read" },
      { code: "use(typeof f);", name: "a function whose type is read" },
      { code: "const g = f;", name: "a function under another name" },
      { code: "let g; g = f;", name: "a function assigned to a variable" },
      { code: "f = null;", name: "a function that's written over" },
      { code: "const o = { f };", name: "a function in a plain object" },
      { code: "use({ [f]: 1 });", name: "a function used as a key" },
      { code: "class A { [f] = 1; }", name: "a function used as a field" },
      { code: "class A { g = f; }", name: "a function in an untyped field" },
      {
        code: "function make() { return f; }",
        name: "a function that's returned",
      },
    ].map(({ code, name }) => ({
      code: `${PAIR} ${code}`,
      errors: TWO,
      name,
    })),
    {
      code: "function f(a, b) { return f(b, a); }",
      errors: TWO,
      name: "a function that only calls itself",
    },
  ],
  valid: [
    { code: "function f() {}", name: "no parameters" },
    { code: "function f(a) {}", name: "one parameter" },
    { code: "function f({ a, b }) {}", name: "one object" },
    { code: "function f(...rest) {}", name: "only a rest parameter" },
    { code: "rows.sort((a, b) => a - b);", name: "an inline comparator" },
    {
      code: "visit(tree, { Map(key, map) {}, pair: (key, pair) => {} });",
      name: "an object's methods and functions",
    },
    {
      code: "class A { constructor(a, b) {} move(x, y) {} }",
      name: "a class's constructor and method",
    },
    ...[
      { code: "rows.sort(f);", name: "a comparator passed by name" },
      { code: "rows.sort(f); f(1, 2);", name: "one that's called too" },
      { code: "new Sorter(f);", name: "a function a constructor takes" },
      { code: "use({ f });", name: "a function in an argument's object" },
      { code: "use([f]);", name: "a function in an argument's list" },
      { code: "use(isUp ? f : null);", name: "a function in a choice" },
      { code: "use(g ?? f);", name: "a function that's a fallback" },
      { code: "window.onerror = f;", name: "a function set on an object" },
      { code: "function g(sort = f) {}", name: "a parameter's default" },
      { code: "f`a${1}`;", name: "a template's tag" },
      { code: "<List compare={f} />;", name: "a function in a JSX prop" },
    ].map(({ code, name }) => ({ code: `${PAIR} ${code}`, name })),
    {
      code: "const f = (a, b) => a - b; rows.sort(f);",
      name: "an arrow passed by name",
    },
    {
      code: "function f(a, b) { return f(b, a); } rows.sort(f);",
      name: "a comparator that calls itself",
    },
    {
      code: "function walk(node, index) { node.children.forEach(walk); }",
      name: "a function passed by name only inside itself",
    },
  ],
});

TYPESCRIPT_TESTER.run("prefer-object-param with types", PREFER_OBJECT_PARAM, {
  invalid: [
    {
      code: "function f(this: A, a: string, b: string): void {}",
      errors: TWO,
      name: "two parameters after this",
    },
    {
      code: "function f(a: A, b: B): string { return ''; } type F = typeof f;",
      errors: TWO,
      name: "a function whose type is queried",
    },
    {
      code: "function f(a: A, b: B): void {} const o = { f } as const;",
      errors: TWO,
      name: "a function in an as const object",
    },
    {
      code: "function f(a: A, b: B): void {} namespace f {}",
      errors: TWO,
      name: "a function merged with a namespace",
    },
  ],
  valid: [
    {
      code: "function f(this: A, a: string): void {}",
      name: "one parameter after this",
    },
    {
      code: "function f(a: unknown, b: B): a is A { return true; }",
      name: "a type predicate",
    },
    {
      code: "function f(a: unknown, b: B): asserts a {}",
      name: "an assertion",
    },
    {
      code: "function f(a: A): A; function f(a: A, b: B): B; function f(a: A, b?: B): A | B { return b ?? a; }",
      name: "an overloaded function",
    },
    { code: "declare function f(a: A, b: B): void;", name: "a declaration" },
    {
      code: "const onEvent: Handler = (event, context) => {};",
      name: "an arrow with a written type",
    },
    {
      code: "const onEvent = ((event, context) => {}) satisfies Handler;",
      name: "an arrow that satisfies a type",
    },
    ...[
      { code: "const g: G = f;", name: "a function given a written type" },
      { code: "const o: O = { f };", name: "a function in a typed object" },
      { code: "const g = f satisfies G;", name: "one that satisfies a type" },
      { code: "const g = f as G;", name: "one cast to a type" },
      { code: "const g = <G>(<unknown>f);", name: "one cast in angles" },
      { code: "use(f!);", name: "one passed with a !" },
      { code: "use([f] as const);", name: "one passed in an as const list" },
      { code: "class A { g: G = f; }", name: "a typed field's function" },
      { code: "@f class A {}", name: "a decorator" },
    ].map(({ code, name }) => ({
      code: `function f(a: A, b: B): void {} ${code}`,
      ...(code.includes("<G>")
        ? {
            languageOptions: {
              parserOptions: { ecmaFeatures: { jsx: false } },
            },
          }
        : {}),
      name,
    })),
    {
      code: "function Row(props: Props, ref: Ref): null { return null; } <Row />;",
      name: "a component",
    },
  ],
});
