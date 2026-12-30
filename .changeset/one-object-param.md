---
"@jjloneman/jj-kit-eslint-config": minor
"@jjloneman/jj-kit-eslint-plugin": minor
---

Add `jj-kit/prefer-object-param`, on in the plugin's `recommended` and so in the config for TypeScript, which reports a named function with two or more parameters, so it takes one object instead. It leaves alone a signature something else fixes: a callback, inline or passed by name as `rows.sort(byName)` does, a function with a written type, an overload and a type predicate; methods and constructors don't count. The config also turns on ESLint's `func-style`, so a named function is a `function` declaration rather than an arrow bound to a variable, unless that variable has a written type. Neither has a fix.
