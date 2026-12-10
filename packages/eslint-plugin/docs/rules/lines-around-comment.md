# jj-kit/lines-around-comment

- One of [`jj-kit-eslint-plugin`](../../README.md#-rules)'s rules.
- Its config example imports `kitPlugin` and `defineConfig` as the README's
  [Setup](../../README.md#-setup) does.

- **Wants a blank line above a comment, as
  [`@stylistic/lines-around-comment`](https://eslint.style/rules/lines-around-comment)
  does, except where the comment opens a value or a list**, where Prettier
  deletes any blank line, so `eslint --fix` and Prettier would undo each other.
  - It runs stylistic's own rule inside it, on the same options, and takes its
    options schema, so it's a drop-in replacement: turn stylistic's off and this
    one on with your options.
  - It drops only stylistic's report of a missing line above such a comment;
    every other report passes through, fix and all, and so does a report of a
    shape it doesn't know, so a later stylistic release falls back to
    stylistic's own checks.
- **A comment opens a value or a list right under a token that leaves one
  open:**
  - any punctuator but `,`, `;`, `)`, `]`, `}`, `.`, `?.` and `...`, such as
    `=`, `+=`, `(`, `{`, `[`, `<`, `=>`, `:`, `&&` or `!`;
  - `as`, `satisfies`, `in` and `instanceof`;
  - a comma between type parameters, type arguments or the parts of a sequence
    expression, which Prettier joins with no blank line;
  - a template's `${`;
  - a JSX element's name, above its first attribute.
  - Not a punctuator or word that ends its node, which ends an operand instead:
    a postfix `!`, `++` or `--`, a `>` closing type arguments, the `:` of a
    `case` with no statements, or a variable named `as`.
- **A comment after an item still needs the blank line**, since Prettier keeps
  one there: after a statement, a comma between arguments, elements or
  properties, a union's earlier member, a member chain's link, or an empty
  `case`.
- **It needs `@stylistic/eslint-plugin` 6.0.1 or a later 6.x**, an optional
  peer; `recommended` leaves it out, since it needs the options you give it.
- **Fixable**: the fix adds the blank line, as stylistic's does.

```ts
export default defineConfig({
  files: ["**/*.ts"],
  plugins: { "jj-kit": kitPlugin },
  rules: {
    "jj-kit/lines-around-comment": [
      "error",
      { allowBlockStart: true, beforeLineComment: true },
    ],
  },
});
```

- ❌ Fails:

```ts
const a = 1;
// Why b.
const b = 2;
```

- ✅ Passes:

```ts
export type SkillState =
  /** It matches the installed version's text. */
  | "current"

  /** Something is there that `okf init` didn't write. */
  | "foreign";
```
