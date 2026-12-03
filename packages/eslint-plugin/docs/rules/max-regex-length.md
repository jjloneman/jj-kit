# jj-kit/max-regex-length

- One of [`jj-kit-eslint-plugin`](../../README.md#-rules)'s rules.
- Its config example imports `kitPlugin` and `defineConfig` as the README's
  [Setup](../../README.md#-setup) does.

- **Reports a regex whose text runs past column 80**, which Prettier can't wrap,
  since it never breaks a regex literal or a string.
  - It reads a regex literal, and each string, template or `String.raw` piece of
    a global `RegExp` call's first argument, with or without `new`, or as
    `globalThis.RegExp`.
    - It looks through a `+`, a conditional's branches, a `??` or `||`, the
      right of an `&&`, TypeScript's `as`, `satisfies`, `!` and `<type>`, an
      optional chain, a template's substitutions and an array whose `.join(…)`
      is called, but not inside any other call, such as `escape("…")`.
    - A named piece is read too: a string, template or `String.raw` piece that's
      a `const` in the same file, or an element of a `const` array, when any
      read of its name is regex text through the same steps, followed from
      `const` to `const`, an array's through a `.join(…)`, a conditional's
      branch or a spread into another array.
      - A `let` or `var`, a destructured name, an import, a value read from an
        object, such as `PATTERNS[key]`, and a function's parameter aren't
        followed.
    - So is the value of an object's key or a class's field, `accessor` or not,
      whose camelCase name ends in `Pattern`, such as `pathPattern`,
      `argsIgnorePattern` or `ignoreURLPattern`, ESLint's own name for an option
      holding regex text, written as a name or a string: a string, an array of
      them, or perfectionist's `{ pattern, flags }`, alone or in such an array,
      under `as const` or `satisfies` or not.
      - A bare `pattern` key isn't read, since it often holds a glob; a glob or
        other text under a `*Pattern` key is read anyway.
    - Any other long string or template isn't read, such as a message, or a JSON
      fixture in `String.raw`.
    - A `RegExp` or `globalThis.RegExp` call, or a `String.raw` tag, is read
      only where its name refers to the global, so not under a parameter or an
      import of that name; a type-only declaration, such as TypeScript's
      `interface RegExp`, binds no value and doesn't count.
    - Any other tag isn't read.
  - A literal's end includes its closing quote, backtick or slash, a template
    piece's `${`, and a regex literal's flags, but not a `;` or `,` after it.
  - After a point Prettier breaks at, after `=`, `+`, `&&`, `||`, `??`, `?`, an
    opening `(`, `[` or `{`, a comma or a semicolon, but not a key's `:`, it's
    measured where it would end on a line of its own, with the template or
    `String.raw` call it's in and any code between, such as `return `, two
    columns past the line's indent, since `pnpm lint:fix` and a pre-commit hook
    run ESLint before Prettier.
    - With no such point before it on its line, such as when it opens the line
      or follows only `return `, it's measured where it ends; a template's `${`
      isn't such a point, since Prettier never breaks inside a template.
    - A template, or `String.raw` and its template, that's a `const`'s, a
      field's or a key's whole value is measured with its name and `=` or `:`,
      since Prettier never breaks after the `=` or `:` before a template, joined
      back onto one line when it's broken there, from after any decorator, but
      not past a comment.
    - A string that's a `*Pattern` or `pattern` key's value is measured on a
      line of its own, two columns past its key's, with the key two columns past
      the line's indent for each `[` or `{` still open before it there, since
      Prettier breaks after a key five or more columns wide before a string; a
      regex literal there is still measured where it ends.
  - Columns count code points, with a tab as one, so an astral character counts
    once.
    - Prettier counts a tab as its `tabWidth` and a wide character, such as an
      emoji, as two, so a line holding one can measure differently.
- **Fixes a long alternation** into one `String.raw` piece per alternative,
  joined with `|` in a `new RegExp(…)`, keeping the regex's `.source` and
  `.flags` as they were.
  - It fixes a regex literal, or a `RegExp` call whose first argument is a
    single string, template with no substitutions, or `String.raw` template,
    with flags that are a literal or absent.
  - The alternation is the whole pattern's (`a|b|c`), or one group's among its
    top-level elements (`(?:…)`, `(…)` or `(?<name>…)`, quantified or not), with
    the text around it, such as `^\s*(?:` and `)`, as pieces concatenated before
    and after.
    - A group's is split only when it's most of the pattern's text, so a small
      group in a long pattern isn't.
  - An alternative still past the limit on its own line is reported again, as a
    piece of the call, without a fix.
  - A named piece, or one under a `*Pattern` key, isn't fixed, since its flags,
    which decide how it parses, aren't known there; its message asks to split it
    into smaller named pieces.
  - Naming the pieces, and sharing them between patterns, is left to you.
- **Reports without a fix**:
  - a long pattern with no such alternation, such as a long character class, a
    lookaround spanning the whole pattern, or two groups with alternations;
  - a pattern `@eslint-community/regexpp` can't parse, or whose flags aren't a
    literal;
  - a pattern holding a backtick, a `${`, a control character, U+2028, U+2029 or
    a lone surrogate, which a `String.raw` template can't hold unchanged;
  - a regex literal that is itself a `RegExp` call's first argument;
  - a regex where a value binding, such as a parameter, takes the name of
    `RegExp` or `String`, which the fix would write, so it would name the
    binding instead; a string or template source needs `String` alone;
  - a named piece, or one under a `*Pattern` key, whose flags aren't known
    there;
  - a regex inside a function, a class field or a loop, where the fix's
    `new RegExp(…)` would be built on every call: hoist it to a named constant
    instead.
- **Options:**
  - `max`, the last column a regex may end at, `80` by default:

```ts
export default defineConfig({
  extends: [kitPlugin.configs.recommended],
  files: ["**/*.ts"],
  rules: {
    "jj-kit/max-regex-length": ["error", { max: 100 }],
  },
});
```

- ❌ Fails, with a fix:

```ts
const DIRECTIVE =
  /^\s*(?:eslint-disable(?:-next-line)?|prettier-ignore|@ts-expect-error|biome-ignore)/u;
```

- ✅ Passes, as the fix and Prettier write it:

```ts
const DIRECTIVE = new RegExp(
  String.raw`^\s*(?:` +
    [
      String.raw`eslint-disable(?:-next-line)?`,
      String.raw`prettier-ignore`,
      String.raw`@ts-expect-error`,
      String.raw`biome-ignore`,
    ].join("|") +
    String.raw`)`,
  "u"
);
```

- ❌ Fails, without a fix, as a named piece a `RegExp` call reads:

```ts
const DIRECTIVES = String.raw`eslint-disable(?:-next-line)?|prettier-ignore|@ts-expect-error|biome-ignore`;
const DIRECTIVE = new RegExp(String.raw`^\s*(?:${DIRECTIVES})`, "u");
```

- ✅ Passes, built from named pieces by hand:

```ts
/** An ESLint directive that disables a rule. */
const ESLINT_DISABLE = String.raw`eslint-disable(?:-next-line)?`;

/** A comment that opens with a tool's directive. */
const DIRECTIVE = new RegExp(
  String.raw`^\s*(?:${[ESLINT_DISABLE, "prettier-ignore"].join("|")})`,
  "u"
);
```
