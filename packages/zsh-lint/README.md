# @jjloneman/jj-kit-zsh-lint

<!-- jj-kit-badges:start -->

[![CI status on main](https://img.shields.io/github/actions/workflow/status/jjloneman/jj-kit/ci.yml?branch=main&label=CI&logo=githubactions&logoColor=white)](https://github.com/jjloneman/jj-kit/actions/workflows/ci.yml?query=branch%3Amain)
[![npm downloads per month](https://img.shields.io/npm/dm/@jjloneman/jj-kit-zsh-lint?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-zsh-lint)
[![Source on GitHub](https://img.shields.io/badge/GitHub-jjloneman%2Fjj--kit-181717?logo=github&logoColor=white)](https://github.com/jjloneman/jj-kit/tree/main/packages/zsh-lint)
[![Last published](https://img.shields.io/npm/last-update/@jjloneman/jj-kit-zsh-lint?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-zsh-lint)
[![License](https://img.shields.io/npm/l/@jjloneman/jj-kit-zsh-lint?logo=opensourceinitiative&logoColor=white)](https://github.com/jjloneman/jj-kit/blob/main/LICENSE)
[![npm version](https://img.shields.io/npm/v/@jjloneman/jj-kit-zsh-lint?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-zsh-lint)
[![Design decisions in OKF](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2Fjjloneman%2Fjj-kit%2Fmain%2Fdocs%2Fdecisions%2Findex.md&search=okf_version%3A%20%22%28.%2A%29%22&replace=v%241&label=%F0%9F%93%9A%20OKF)](https://github.com/jjloneman/jj-kit/blob/main/docs/decisions/zsh-lint-package.md)
[![Provenance signed](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fregistry.npmjs.org%2F%40jjloneman%2Fjj-kit-zsh-lint%2Flatest&search=%22predicateType%22%3A%22https%3A%2F%2Fslsa%5C.dev%2Fprovenance%2Fv%5B0-9%5D%2B%22&replace=signed&label=provenance&color=brightgreen&logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-zsh-lint)
[![Unpacked size](https://img.shields.io/npm/unpacked-size/@jjloneman/jj-kit-zsh-lint?logo=npm&logoColor=white)](https://www.npmjs.com/package/@jjloneman/jj-kit-zsh-lint)

<!-- jj-kit-badges:end -->

- The `jj-kit-zsh-lint` command, which checks a repo's zsh for mistakes that
  `zsh -n` lets through, such as a hidden exit status or a `local path`, and for
  one consistent style.
- It runs on macOS, with the system's own zsh, awk and grep, and needs no Node.
- Part of [jj-kit](https://github.com/jjloneman/jj-kit), my shared repo kit.

## 📖 Table of contents

- [📦 Install](#-install)
- [🔌 Setup](#-setup)
- [🐚 jj-kit-zsh-lint](#-jj-kit-zsh-lint)
- [🔎 Which files it checks](#-which-files-it-checks)
- [🗂️ File classes](#️-file-classes)
- [⚙️ Settings](#️-settings)
- [🙈 Exemptions](#-exemptions)
- [📏 Rules](#-rules)
- [🧩 A repo's own rules](#-a-repos-own-rules)
- [🚧 Known limits](#-known-limits)

## 📦 Install

- macOS, whose `/bin/zsh`, `awk` and `grep` it's written for; elsewhere it exits
  2 with one line. In CI, run it on a macOS runner.

```sh
pnpm add --save-dev --save-exact @jjloneman/jj-kit-zsh-lint
```

## 🔌 Setup

- **Write `zsh-lint.config.zsh`** at the repo's root, saying how its files are
  used:

  ```zsh
  # How this repo's zsh is checked.
  ENTRY_FILES=(bin/* scripts/*.zsh)
  SOURCED_FILES=(lib/*.zsh)
  ```

- **Name the command in a script**, and run that script in the repo's check:

  ```json
  { "scripts": { "lint:zsh": "jj-kit-zsh-lint" } }
  ```

- **See what it will check** with `pnpm exec jj-kit-zsh-lint --list-files`.

## 🐚 jj-kit-zsh-lint

```text
jj-kit-zsh-lint [--config <file>] [--root <folder>] [--no-git]
  [--lib-dir | --list-files | --list-rules | --list-settings]
```

- **`--root <folder>`** is the folder to check, the one it runs in by default.
  Every path and glob in the config is relative to it.
- **`--config <file>`** is the config, `zsh-lint.config.zsh` in the root by
  default.
- **`--no-git`** walks the root's folders instead of asking git which files it
  has.
- **`--list-files`** prints the files it would check.
- **`--list-rules`** prints every rule, marking a repo's own as `(local)`.
- **`--list-settings`** prints every setting and the kind of value it takes.
- **`--lib-dir`** prints the folder `scan.zsh` is in, for a tool that sources
  it.
- **A finding is one line**, `path:line: rule: message`.
- **Exit codes:**
  - `0`: no findings;
  - `1`: findings;
  - `2`: it couldn't check everything, such as for a config that fails, a file
    it can't read, no zsh files at all, or a run that stopped partway. This is
    never a pass.

## 🔎 Which files it checks

- **Tracked files, and new ones git doesn't ignore**, that are any of these:
  - matched by `ENTRY_FILES`, `SCRIPT_FILES` or `SOURCED_FILES`;
  - named `*.zsh` or `*.zsh-theme`;
  - a startup file, such as `.zshrc` or `zshenv`, with or without the dot;
  - opened by a zsh shebang, `#compdef` or `#autoload`.
- **Outside a git repo**, such as a hook's export of the index, it walks every
  folder but `node_modules`.
- **A symlink is never followed**, and a submodule is skipped.
- **`IGNORED_FILES`** leaves files out, such as vendored code.

## 🗂️ File classes

| Class     | Setting         | Shebang  | Execute bit                   | Header                   |
| --------- | --------------- | -------- | ----------------------------- | ------------------------ |
| `entry`   | `ENTRY_FILES`   | required | required                      | required                 |
| `script`  | `SCRIPT_FILES`  | required | if `SCRIPT_NEEDS_EXECUTE_BIT` | if `SCRIPT_NEEDS_HEADER` |
| `sourced` | `SOURCED_FILES` | refused  | refused                       | none                     |

- **A file in two classes** is `sourced` first, then `script`, then `entry`, so
  `ENTRY_FILES=(test/*)` can sit beside `SOURCED_FILES=(test/*helpers.zsh)`.
- **A zsh file in none is an `unclassified_file` finding**, so a new script
  can't skip the shebang and header rules unnoticed.
- **`*` in a glob crosses folders**, so `lib/*` matches `lib/a/b.zsh`.
- `zsh-lint.config.zsh` itself is always `sourced`.

## ⚙️ Settings

- **The config is zsh**, run in a subshell that hands back only these settings,
  so nothing else it does reaches the linter.
- **Any mistake in it exits 2:** an unknown setting, a value of the wrong kind,
  an unknown rule, a command that prints anything, or a config that stops before
  its last line.
- Globs may go unquoted, since the config runs with globbing off.

| Setting                     | Default                  | What it sets                                                     |
| --------------------------- | ------------------------ | ---------------------------------------------------------------- |
| `BRACES_SPECIAL_PARAMETERS` | `0`                      | `1` makes `no_bare_variable` ask for `${?}` and `${@}` too       |
| `DISABLED_RULES`            | `()`                     | Rules to turn off everywhere                                     |
| `ENTRY_FILES`               | `()`                     | Globs of the commands someone runs                               |
| `FILE_LINE_LIMIT`           | `300`                    | The most lines a file may have                                   |
| `FUNCTION_LINE_LIMIT`       | `40`                     | The most lines a function may have                               |
| `HEADER_DEPTH`              | `15`                     | How many lines from the top the header may take                  |
| `HEADER_PARTS`              | the header below         | The pieces of text the header must hold                          |
| `IGNORED_FILES`             | `()`                     | Globs of files to leave out                                      |
| `LINE_WIDTH_LIMIT`          | `80`                     | The most columns a line may have                                 |
| `LOCAL_RULE_FILES`          | `()`                     | The repo's own rule files                                        |
| `PER_FILE_LINE_LIMITS`      | `()`                     | A file and its own line limit, in pairs, as `(libexec/tool 450)` |
| `ROOT_RUN_FILES`            | `()`                     | Globs of files root runs, for `helper_sources_nothing`           |
| `SCRIPT_FILES`              | `()`                     | Globs of files run by name, as `zsh file`                        |
| `SCRIPT_NEEDS_EXECUTE_BIT`  | `0`                      | `1` makes a `script` file need its execute bit                   |
| `SCRIPT_NEEDS_HEADER`       | `0`                      | `1` makes a `script` file need the header                        |
| `SHEBANG`                   | `#!/bin/zsh -f`          | The first line of every `entry` and `script` file                |
| `SORT_IGNORES_CASE`         | `1`                      | `0` makes the sorting rules tell `A` from `a`                    |
| `SORT_LOCALE`               | `C`                      | The locale, as `locale -a` names it, whose order sorting uses    |
| `SOURCED_FILES`             | `()`                     | Globs of files other zsh sources                                 |
| `VAGUE_NAMES`               | `(data obj res tmp val)` | The names `no_vague_names` refuses                               |

- The default header, whose `setopt` line may be continued onto the next:

  ```zsh
  #!/bin/zsh -f
  emulate -R zsh
  setopt no_short_loops no_unset pipe_fail typeset_silent \
    warn_create_global warn_nested_var
  unset CDPATH
  path=(/usr/bin /bin /usr/sbin /sbin)
  hash -r
  ```

## 🙈 Exemptions

- **`exempt` in the config** lets a file off some rules until an issue is done:

  ```zsh
  exempt bin/old --except comment_width,zsh_syntax \
    --issue https://github.com/example/repo/issues/4
  exempt lib/a.zsh --rules no_echo --lines 10-20 \
    --issue https://github.com/example/repo/issues/5
  ```

- **`--rules`** names the rules it's exempt from, and **`--except`** the only
  ones still checked, joined by commas; give one of the two.
- **`--lines`** limits it to part of the file.
- **An `exemption` finding** reports one with no `--issue`, an unknown rule, or
  a file it doesn't check, and no exemption can hide one. An exemption whose
  rules no longer find anything isn't reported.

## 📏 Rules

| Rule                       | What it asks for                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------- |
| `bash_only_forms`          | No commands, variables or expansions only Bash has                                                 |
| `blank_around_multiline`   | A blank line around each `if`, `for`, `while`, `until` and `case` block                            |
| `blank_before_comment`     | A blank line before a comment, unless it's first in its block                                      |
| `blank_before_return`      | A blank line before `return`, unless it's first in its block                                       |
| `comment_width`            | No comment past `LINE_WIDTH_LIMIT`                                                                 |
| `doc_comment`              | A comment right above every function                                                               |
| `entry_header`             | The header's parts at the top of the files whose class needs them                                  |
| `every_branch_is_if`       | `if` rather than `&&` or <code>&#124;&#124;</code>, which a coverage tracer can't see inside       |
| `exemption`                | Exemptions that name a real file, real rules and an issue                                          |
| `exit_trap_covers_signals` | `HUP`, `INT` and `TERM` traps that exit beside an `EXIT` trap, which `INT` and `TERM` skip         |
| `file_limit`               | No more than `FILE_LINE_LIMIT` lines a file                                                        |
| `function_limit`           | No more than `FUNCTION_LINE_LIMIT` lines a function                                                |
| `git_paths_use_z`          | `-z` where git prints file names, since it quotes unusual ones without it                          |
| `helper_sources_nothing`   | No `source` in a file root runs                                                                    |
| `line_width`               | No line past `LINE_WIDTH_LIMIT`, but for the ones `comment_width` reports                          |
| `mktemp_has_template`      | A template for `mktemp`, since macOS's ignores `TMPDIR` without one                                |
| `mktemp_is_checked`        | A check on the status of each `mktemp -d`, since a failure leaves the path empty                   |
| `no_argzero_in_function`   | No `${0}` in a function, where it's the function's name                                            |
| `no_assign_on_declare`     | No `local x=$(cmd)`, whose status is always 0                                                      |
| `no_backticks`             | `$(...)` rather than backticks                                                                     |
| `no_bare_emulate_l`        | No `emulate -L` without options, which turns off `no_unset`                                        |
| `no_bare_variable`         | Braces on every variable, as `${name}`                                                             |
| `no_dollar_hash`           | `${#}` rather than `$#`                                                                            |
| `no_echo`                  | `print -r --` rather than `echo`                                                                   |
| `no_function_keyword`      | `name() {` rather than `function name`                                                             |
| `no_glob_repeat_hash`      | No `#` after a bracket class, which needs `extended_glob`                                          |
| `no_grep_q_in_pipeline`    | No `grep -q` in a pipeline, which `pipe_fail` reports as a failure                                 |
| `no_negated_pipeline`      | No `!` before a pipeline, as `pipe_fail` makes a failed first command read as no match             |
| `no_nested_substitution`   | No `${$(cmd)}`, which loses the status anywhere but in an assignment; assign the output first      |
| `no_prompt_data`           | No variable or command in `print -P`, which reads a `%` in its output as a prompt escape           |
| `no_regex_match`           | A pattern with `==` rather than `=~`                                                               |
| `no_short_forms`           | `then` and `do` rather than zsh's short forms                                                      |
| `no_single_bracket`        | `[[ ]]` or `(( ))` rather than `[ ]`                                                               |
| `no_special_names`         | No variable named after one zsh treats specially, such as `path`, but for `export` and `local IFS` |
| `no_vague_names`           | No name in `VAGUE_NAMES`                                                                           |
| `read_uses_r`              | `read -r`, as plain `read` drops backslashes                                                       |
| `setopt_names_exist`       | Only real option names after `setopt`, since a wrong one doesn't stop a script                     |
| `shebang`                  | The shebang and execute bit the file's class needs                                                 |
| `sorted_case_branches`     | `case` branches in order, with the catch-all last                                                  |
| `sorted_constants`         | Neighboring `typeset -gr` constants in order                                                       |
| `sorted_functions`         | Functions in order, with `main` last                                                               |
| `sorted_source_lines`      | Neighboring `source` lines in order                                                                |
| `unchecked_cd`             | A check on each `cd` that starts a statement                                                       |
| `unclassified_file`        | A class for every zsh file                                                                         |
| `zsh_syntax`               | A file `zsh -n` accepts                                                                            |

- **`no_special_names` never reports** `LANG`, `LC_*`, `TERM`, `TERMINFO` or
  `TERMINFO_DIRS`, since `local LC_ALL=C` is how a function sets its own locale.
- **`exit_trap_covers_signals` takes an ignored signal too**, as `trap '' HUP`,
  and an action that calls one of the file's own functions that exits. A plain
  one is `trap 'exit 130' INT`, with 129 for `HUP` and 143 for `TERM`.
- **`mktemp_is_checked` accepts** an `if ! folder="$(mktemp -d …)"`, a `||`, or
  a next command that reads the status or tests the variable. It passes a file
  that turns on `err_exit`.
- **`no_nested_substitution` passes one with flags**, as `${(f)"$(cmd)"}`, which
  is how zsh splits lines.
- **To color a value**, print it with `print -r --`, and expand only the color,
  as `"${(%):-%F{red\}}"`.
- **An `# Order:` comment** right above a function, constant, branch or `source`
  line says why it's out of order, and the sorting rules accept it.

## 🧩 A repo's own rules

- **Name the files in `LOCAL_RULE_FILES`**; every function in them named
  `rule_<name>` runs once for each file, and `repo_rule_<name>` once at the end:

  ```zsh
  # Rejects a hard-coded home folder.
  rule_no_home_path() {
    report_pattern no_home_path code '/Users/' 'use ${HOME}'
  
    return 0
  }
  ```

- **They run in the linter itself**, so a file that exits, stops before its last
  function or redefines one of the linter's functions exits 2.
- **End each rule with `return 0`**, since one that returns anything else, or
  calls a command by a name that doesn't exist, exits 2.
- **Declare a global with `typeset -g`**, since the file is sourced from a
  function.
- **A tool may source `scan.zsh` too**, from the folder `--lib-dir` prints,
  after setting `VIEW_DIR` to a folder it may write in. These are what both can
  rely on:
  - `load_views <file>` fills `SOURCE_LINES`, `CODE_LINES`, `COMMENT_LINES` and
    `EXPAND_LINES`, one item per line: the file as written, its code without
    quoted text or comments, its comments, and its code with the quoted text a
    variable expands in;
  - it fills `TEXT_LINES` as well, with 1 for each line that starts inside a
    quote or a heredoc and 0 for the others;
  - it also fills `STATEMENT_TEXTS`, with continued lines joined,
    `STATEMENT_LINES`, where each starts, and `FUNCTION_NAMES`,
    `FUNCTION_STARTS` and `FUNCTION_ENDS`;
  - `collect_statements` fills the two statement arrays from `CODE_LINES` alone;
  - `CURRENT_FILE` is the file being checked;
  - `report <line> <rule> <message>` reports a finding;
  - `report_pattern <rule> <view> <regex> <message> [<exclude>]` reports each
    line of the `code`, `comment`, `expand` or `statement` view the regex
    matches;
  - `tool_error <message>` makes the run exit 2;
  - `trim_line <line>` puts the line without its outer spaces in `TRIMMED_LINE`;
  - `awk -v view=<code|comment|expand|text> -f "${LINT_DIR}/mask.awk" <file>`
    prints one view, and `LINT_DIR` is the folder itself.

## 🚧 Known limits

- **It reads zsh with patterns, not a parser**, tracking quotes, heredocs,
  arithmetic, command substitutions and comments, so an unusual form can hide a
  problem or be reported wrongly; turn a rule off or exempt the file, and open
  an issue.
- **`mktemp_has_template` can't tell what a command such as `sudo` or `env`
  runs.** After one, it reports a `mktemp` that ends its line or substitution,
  even one that's only an argument, and misses one that a redirect or another
  command follows, as in `sudo mktemp -d > file`.
- **`exit_trap_covers_signals` reads one file at a time, in no order**, so it
  reports an `EXIT` trap whose signal traps are in a file this one sources, or
  only set a flag the script stops on, and misses signal traps that a later
  `trap - INT` removes.
- **`git_paths_use_z` reads only `ls-files`, `diff` and `grep`**, and misses a
  command run through a function of the repo's own. It also reports one whose
  `-z` is in a variable, whose output goes to `/dev/null`, or that starts a line
  of an array.
- **The rules on `git`, `print -P` and `mktemp -d` miss a command in a
  heredoc**, and `mktemp_is_checked` misses one on a line of its own inside
  `$( … )`.
- **`mktemp_is_checked` reads only the next command**, so it reports a folder
  that a later one checks, or that is checked through a copy of the variable.
- **`no_prompt_data` can't tell a safe value**, so it reports a count, as
  `${#files}`, and one whose `%` is doubled, as `${name//\%/%%}`.
- **`no_negated_pipeline` can't tell a search from other work**, so it reports
  `if ! a | b` where any failure means the same thing, as with two `tar`
  commands; keep the pipeline's status in a variable and test that.
- **A shift in zsh's old `$[ … ]` arithmetic, such as `$[1 << 2]`, hides the
  rest of the file from most rules**; write `$((1 << 2))`. So can a single quote
  among other text in an expansion's own quotes, as in `"${name//"it's"/}"`.
- **`unchecked_cd` misses a `cd` that opens a group**, as in `(cd a; b)`,
  `$(cd a; b)` or `{ cd a; b; }`.
- **`no_echo` misses an `echo` with no space after it**, as in `echo;`,
  `$(echo)` or `echo>&2`.
- **An unpaired brace that's only text can move the end of a function that opens
  on its line**; keep the brace in a variable, or write `\{` or `\}` in a
  pattern with no quotes of its own, as in `"${1//\{a/}"`, since a backslash in
  those quotes stays in the text.
  - A `{` makes a one-line function look open, as in
    `f() { [[ ${1} == *{* ]]; }`, up to the next function or the next `}` that
    starts a line, and a `}` ends a longer one there.
  - One in quotes, or alone in a bracket class, as in `[{]` or `[^{]`, is read
    right. In quotes nested in an expansion's, it is only when it's alone in
    them and starts the pattern, as in `"${1//"{"/}"`, and not in
    `"${1//"{a"/}"` or `"${1:-"{"}"`.
- **A function that opens on the line where another closes is misread**: after a
  one-line function, as in `a() { x; }; b() {`, it's missed, and after a longer
  one, as in `}; b() {`, it's reported under the name `}; b`.
- **A very long file is slow:** 20,000 lines took 18 seconds of processor time
  on an Apple silicon Mac on 2026-12-25. So is a very long line: one of 10,000
  characters took 4 seconds on 2026-12-27.

<!-- probe -->
