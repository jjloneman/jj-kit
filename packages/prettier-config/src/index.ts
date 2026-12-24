/*
 * The kit's base Prettier config, which a repo re-exports from its own
 * `prettier.config.ts`.
 *
 * - Plugins are imported modules, not names: Prettier resolves a name from
 *   the consumer's folder, where pnpm's strict `node_modules` hides this
 *   package's own dependencies.
 *
 * - jj-kit loads this file itself under Node's type stripping, so it uses
 *   only erasable syntax and `.ts` import specifiers; consumers load the
 *   built `dist/`, since Node won't strip types under `node_modules`.
 */

import type { Config, Plugin, SupportLanguage } from "prettier";

import path from "node:path";
import * as SH_PLUGIN from "prettier-plugin-sh";

/**
 * A Prettier config whose `overrides` and `plugins` are always set.
 *
 * - So a consumer can spread both into its own config with no `?? []`.
 */
export type BaseConfig = {
  /** The per-file overrides, in order; a later match wins. */
  overrides: Override[];

  /**
   * The plugins: the base's own are imported modules, and a consumer may add
   * names of plugins it installs itself.
   */
  plugins: PluginEntry[];
} & Config;

/** One entry of a Prettier config's `overrides`. */
export type Override = NonNullable<Config["overrides"]>[number];

/** One entry of a Prettier config's `plugins`: a module, a name or a URL. */
export type PluginEntry = NonNullable<Config["plugins"]>[number];

/**
 * The file extensions Prettier 3 parses as JSONC, the one JSON parser that
 * honors `trailingComma`.
 *
 * - Plain `.json` files, `tsconfig.json` included, go to the `json` parser,
 *   which never prints trailing commas, so they need no entry.
 *
 * - Frozen with its override.
 *
 * - A test checks this list against Prettier's own `getSupportInfo()`, so a
 *   Prettier release that adds one fails it.
 */
const JSONC_FILES: string[] = [
  "*.code-snippets",
  "*.code-workspace",
  "*.hujson",
  "*.jsonc",
  "*.sublime-build",
  "*.sublime-color-scheme",
  "*.sublime-commands",
  "*.sublime-completions",
  "*.sublime-keymap",
  "*.sublime-macro",
  "*.sublime-menu",
  "*.sublime-mousemap",
  "*.sublime-project",
  "*.sublime-settings",
  "*.sublime-theme",
  "*.sublime-workspace",
  "*.sublime_metrics",
  "*.sublime_session",
];

/**
 * The base's overrides, each frozen down to its `options`, so a consumer
 * can't change them for every other config in the same process.
 *
 * - Spread them into a config's own `overrides` to keep them.
 */
export const OVERRIDES: readonly Override[] = Object.freeze(
  (
    [
      /*
       * Git hooks are shell scripts with no extension, so Prettier can't infer
       * a parser from the filename.
       *
       * - Matched by `!(*.*)` (extensionless files only) rather than
       *   `.githooks/*`, so a non-shell file added later keeps its own parser.
       */
      {
        files: ".githooks/!(*.*)",
        options: { parser: "sh" },
      },

      // JSONC files are hand-edited, so keep them free of the trailing commas
      // the es5 default would add.
      {
        files: JSONC_FILES,
        options: { trailingComma: "none" },
      },

      /*
       * Wrap Markdown at `printWidth`, so files read well side by side in
       * GitHub and VS Code.
       *
       * - Scoped to Markdown files because `proseWrap` also rewraps YAML's
       *   folded scalars: at the top level it split jj-kit's own workflows, a
       *   `concurrency.group` and a `run: >-` command, mid-expression.
       *
       * - Frontmatter is YAML inside the Markdown, so a long `description`
       *   there wraps too.
       *
       * - Changesets and changelogs are left alone, since a wrapped summary
       *   would reach `CHANGELOG.md` as several lines, and Changesets runs
       *   Prettier on each changelog it writes; `.changeset/README.md` still
       *   wraps.
       *
       * - `files` has a slash so `excludeFiles` matches the whole path; with a
       *   bare `*.md`, Prettier matches the exclusion by basename too.
       */
      {
        excludeFiles: ["**/.changeset/!(README).md", "**/CHANGELOG.md"],
        files: "**/*.md",
        options: { proseWrap: "always" },
      },
    ] satisfies Override[]
  ).map((override) => freezeOverride(override))
);

/**
 * The `prettier-plugin-sh` languages the base keeps: shell, and the scripts
 * written in it.
 *
 * - The plugin also claims ignore files, `.env`, Dockerfiles and more, which
 *   its shell printer rewrites or rejects, so the base drops them and Prettier
 *   skips them as it does any file it can't infer a parser for.
 *
 * - A test checks this list against the plugin's own, so a release that adds
 *   a language fails it.
 */
const SHELL_LANGUAGES: ReadonlySet<string> = new Set([
  "Alpine Abuild",
  "Gentoo Ebuild",
  "Gentoo Eclass",
  "husky",
  "OpenRC runscript",
  "Shell",
]);

/**
 * Names in the `Shell` language's lists that aren't sh files, which the base
 * drops from it.
 *
 * - `.cshrc`, `cshrc`, `.login` and `login` are csh startup files, which the
 *   sh parser rejects.
 *
 * - `.tmux.conf`, `tmux.conf` and `.tmux` are tmux config, or a tmux
 *   plugin's script that tmux config also takes, and a `tmux` Markdown
 *   fence would match `.tmux`.
 *
 * - `.cgi` and `.fcgi` scripts are as often Perl or Python as shell.
 *
 * - `.flaskenv` is a dotenv file and `.bash_history` a log of commands.
 *
 * - `9fs`, `man` and the `rc` interpreter are taken to be Plan 9's rc shell,
 *   from their names; that's unchecked.
 */
const NOT_SHELL_NAMES: ReadonlySet<string> = new Set([
  ".bash_history",
  ".cgi",
  ".cshrc",
  ".fcgi",
  ".flaskenv",
  ".login",
  ".tmux",
  ".tmux.conf",
  "9fs",
  "cshrc",
  "login",
  "man",
  "rc",
  "tmux.conf",
]);

/**
 * The lists of a language that Prettier matches a file or a Markdown fence's
 * tag against.
 */
const NAME_LISTS: readonly (
  "aliases" | "extensions" | "filenames" | "interpreters"
)[] = ["aliases", "extensions", "filenames", "interpreters"];

/**
 * `prettier-plugin-sh` with only {@link SHELL_LANGUAGES}, less
 * {@link NOT_SHELL_NAMES}, frozen down to each language's lists.
 *
 * - Its parsers, printers and options stay whole, so an override can still
 *   set `parser: "sh"` or `parser: "dockerfile"` for any file.
 */
const SHELL_PLUGIN: Plugin = createShellPlugin();

/** The base's plugins, frozen for the same reason as {@link OVERRIDES}. */
export const PLUGINS: readonly PluginEntry[] = Object.freeze([SHELL_PLUGIN]);

/** The base config, with its own copies of the two frozen lists. */
const CONFIG: BaseConfig = {
  overrides: [...OVERRIDES],
  plugins: [...PLUGINS],
  trailingComma: "es5",
};

/**
 * Copies a language, leaving out {@link NOT_SHELL_NAMES}.
 *
 * - A language matched by `isSupported`, as `husky` is by any file directly
 *   in `.husky/`, keeps only files with no dot in their name, as Prettier's
 *   own shebang match does, so a dropped kind of file put there, such as
 *   `.husky/.gitignore`, stays dropped.
 *
 * @param language - the plugin's language to copy.
 * @returns the frozen copy, whose name lists are frozen too.
 */
function copyShellLanguage(language: SupportLanguage): SupportLanguage {
  const copy: SupportLanguage = { ...language };
  const { isSupported } = language;

  if (isSupported !== undefined) {
    copy.isSupported = (options) =>
      !path.basename(options.filepath).includes(".") && isSupported(options);
  }

  for (const list of NAME_LISTS) {
    const names = language[list]?.filter((name) => !NOT_SHELL_NAMES.has(name));

    if (names !== undefined) {
      Object.freeze(names);
      copy[list] = names;
    }
  }

  return Object.freeze(copy);
}

/**
 * Copies `prettier-plugin-sh`, keeping only {@link SHELL_LANGUAGES}.
 *
 * @returns the frozen copy, whose `languages` list is frozen too.
 */
function createShellPlugin(): Plugin {
  const languages = SH_PLUGIN.languages
    .filter((language) => SHELL_LANGUAGES.has(language.name))
    .map((language) => copyShellLanguage(language));

  Object.freeze(languages);

  return Object.freeze({ ...SH_PLUGIN, languages });
}

/**
 * Freezes an override, its `excludeFiles`, its `files` and its `options`, the
 * objects a consumer could reach through a spread copy of {@link OVERRIDES}.
 *
 * @param override - the override to freeze.
 * @returns the same override, frozen.
 */
function freezeOverride(override: Override): Override {
  Object.freeze(override.excludeFiles);
  Object.freeze(override.files);
  Object.freeze(override.options);

  return Object.freeze(override);
}

export default CONFIG;
