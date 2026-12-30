# jj-kit/prefer-object-param

- One of [`jj-kit-eslint-plugin`](../../README.md#-rules)'s rules, on in
  `recommended`.

- **Reports a named function with two or more parameters**, such as
  `function resize(width, height)`, so it takes one object instead: each call
  then names its values, and no two of one type can be swapped.
  - A named function is a `function` declaration, a default export, or an arrow
    or a function expression bound to a variable with no written type.
  - An optional parameter and a rest parameter count; TypeScript's `this`
    parameter doesn't.
- **It leaves alone a signature its author can't change:**
  - an inline callback, such as `rows.sort((a, b) => …)`;
  - a function handed over by name in the same file: to a call, as in
    `rows.sort(byName)`, inside an object or a list too; as the first value of a
    variable or a plain field, not an `accessor`, with a written type; as a
    parameter's default, a JSX prop or a template's tag; or set on an object, as
    in `window.onerror = report`;
  - an arrow bound to a variable with a written type, or followed by `satisfies`
    or `as` and a type;
  - a type predicate, such as `value is Row`, which can name only a parameter;
  - an overloaded function, and a `declare function`.
- **It leaves alone methods and constructors**, since a base class, an interface
  or a library often fixes them.
- **It reads one file at a time**, so it reports a function that only a
  framework or another file calls with several arguments. It also reports one
  that's returned, or assigned to a typed variable after its declaration. Bind
  it to a `const` with that type, or turn the rule off on that line and say why.
- **It has no fix**, since every call changes with the function.
- **Options:** none.

- ❌ Fails:

```ts
function resize(width: number, height: number): void {
  canvas.width = width;
  canvas.height = height;
}
```

- ✅ Passes:

```ts
function resize({ height, width }: { height: number; width: number }): void {
  canvas.width = width;
  canvas.height = height;
}
```

```ts
function byName(a: Row, b: Row): number {
  return a.name.localeCompare(b.name);
}

rows.sort(byName);
```

```ts
export const REDUCE: Reducer<State, Action> = (state, action) => ({
  ...state,
  ...action.patch,
});
```
