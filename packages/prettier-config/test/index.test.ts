import { getSupportInfo } from "prettier";
import * as SH_PLUGIN from "prettier-plugin-sh";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import CONFIG, { OVERRIDES, PLUGINS } from "../src/index.ts";
import { DROPPED_FILES } from "./dropped-files.ts";
import { createScratch, type Scratch } from "./format.ts";

/** The `prettier-plugin-sh` languages the base keeps, which are all shell. */
const KEPT_LANGUAGES: string[] = [
  "Alpine Abuild",
  "Gentoo Ebuild",
  "Gentoo Eclass",
  "husky",
  "OpenRC runscript",
  "Shell",
];

/**
 * The `prettier-plugin-sh` languages the base drops, as of 0.20.2: none is
 * sh, and the shell printer rewrites or rejects each.
 */
const DROPPED_LANGUAGES: string[] = [
  "CODEOWNERS",
  "Dockerfile",
  "dotenv",
  "Git Attributes",
  "hosts",
  "iCalendar",
  "Ignore List",
  "Java Properties",
  "JvmOptions",
  "nvmrc",
  "Nushell",
  "Option List",
  "pkg-config",
  "Tcsh",
  "TextMate Properties",
  "vCard",
];

/** Two lines of prose, each within 80 columns but too long to share a line. */
const WRAPPED_LINES: string[] = [
  "This summary is one long line of prose, written the way an agent writes every",
  "bullet, so a formatter has to choose where to break it.",
];

/** {@link WRAPPED_LINES} as one line, past 80 columns. */
const LONG_LINE: string = WRAPPED_LINES.join(" ");

/** A scratch consumer whose config is the base, re-exported. */
let scratch: Scratch;

describe("the base config", () => {
  beforeAll(() => {
    scratch = createScratch('export { default } from "{{src}}/index.ts";\n');
  });

  afterAll(() => {
    scratch.remove();
  });

  test.each([
    {
      description: "an extensionless git hook is formatted as shell",
      expected: '#!/bin/sh\nif [ "$a" = b ]; then echo hi; fi\n',
      filePath: ".githooks/pre-commit",
      text: '#!/bin/sh\nif [ "$a" = b ];then echo hi;fi\n',
    },
    {
      description: "an extensionless script with a bash shebang is shell",
      expected: "#!/usr/bin/env bash\nif [ a ]; then echo hi; fi\n",
      filePath: "bin/run",
      text: "#!/usr/bin/env bash\nif [ a ];then echo hi;fi\n",
    },
    {
      description: "a `.zshrc` is formatted as shell",
      expected: "alias ll='ls -l'\n",
      filePath: ".zshrc",
      text: "alias   ll='ls -l'\n",
    },
    {
      description: "a Markdown `sh` fence is formatted as shell",
      expected: "```sh\nif [ a ]; then echo hi; fi\n```\n",
      filePath: "README.md",
      text: "```sh\nif [ a ];then echo hi;fi\n```\n",
    },
    {
      description: "a Markdown `gitignore` fence keeps its text",
      expected: "```gitignore\nfoo;bar   x\n```\n",
      filePath: "README.md",
      text: "```gitignore\nfoo;bar   x\n```\n",
    },
    {
      description: "a Markdown `tmux` fence keeps its text",
      expected: "```tmux\nset -g   mouse on\n```\n",
      filePath: "README.md",
      text: "```tmux\nset -g   mouse on\n```\n",
    },
    {
      description: "a husky hook is formatted as shell",
      expected: "pnpm test\n",
      filePath: ".husky/pre-commit",
      text: "pnpm   test\n",
    },
    {
      description:
        "a git hook folder's file with an extension keeps its parser",
      expected: "- item\n",
      filePath: ".githooks/notes.md",
      text: "*   item\n",
    },
    {
      description: "a `.jsonc` file loses its trailing comma",
      expected: '{\n  "a": 1,\n  "b": 2\n}\n',
      filePath: "settings.jsonc",
      text: '{\n  "a": 1,\n  "b": 2,\n}\n',
    },
    {
      description: "a `.code-workspace` file, also JSONC, loses its comma",
      expected: '{\n  "a": 1,\n  "b": 2\n}\n',
      filePath: "app.code-workspace",
      text: '{\n  "a": 1,\n  "b": 2,\n}\n',
    },
    {
      description: "TypeScript gets es5 trailing commas",
      expected: "const a = {\n  b: 1,\n  c: 2,\n};\n",
      filePath: "src/a.ts",
      text: "const a = {\n  b: 1,\n  c: 2\n};\n",
    },
  ])("$description", async ({ expected, filePath, text }) => {
    // Given - a fabricated file in a consumer that re-exports the base

    // When - Prettier formats it through the consumer's config
    const output = await scratch.format({ filePath, text });

    // Then - the base's settings for that path apply
    expect(output).toBe(expected);
  });

  test("its JSONC override names every JSONC file Prettier knows", async () => {
    // Given - the languages this Prettier parses with `jsonc`
    const { languages } = await getSupportInfo();

    const expected = languages
      .filter((language) => language.parsers.includes("jsonc"))
      .flatMap((language) => [
        ...(language.extensions ?? []).map((extension) => `*${extension}`),
        ...(language.filenames ?? []),
      ])
      .toSorted();

    // When - reading the override that drops trailing commas
    const override = OVERRIDES.find(
      (entry) => entry.options?.trailingComma === "none"
    );

    // Then - it lists exactly those files
    expect(override?.files).toStrictEqual(expected);
  });

  test("a JSONC file keeps es5 commas without the override", async () => {
    // Given - a consumer that drops the base's JSONC override
    const bare = createScratch(
      [
        'import BASE, { OVERRIDES } from "{{src}}/index.ts";',
        "",
        "export default { ...BASE, overrides: [OVERRIDES[0]] };",
        "",
      ].join("\n")
    );

    // When - Prettier formats a JSONC file through it
    let output: string;

    try {
      output = await bare.format({
        filePath: "settings.jsonc",
        text: '{\n  "a": 1,\n  "b": 2\n}\n',
      });
    } finally {
      bare.remove();
    }

    // Then - the es5 default adds the comma the override keeps out
    expect(output).toBe('{\n  "a": 1,\n  "b": 2,\n}\n');
  });

  test.each([
    {
      description: "wraps Markdown at 80 columns",
      expected: `- ${WRAPPED_LINES.join("\n  ")}\n`,
      filePath: "docs/guide.md",
      text: `- ${LONG_LINE}\n`,
    },
    {
      description: "wraps the frontmatter in Markdown too",
      expected: `---\nrun: >-\n  ${WRAPPED_LINES.join("\n  ")}\n---\n`,
      filePath: "docs/record.md",
      text: `---\nrun: >-\n  ${LONG_LINE}\n---\n`,
    },
    {
      description: "wraps `.changeset/README.md`, an ordinary doc",
      expected: `- ${WRAPPED_LINES.join("\n  ")}\n`,
      filePath: ".changeset/README.md",
      text: `- ${LONG_LINE}\n`,
    },
    {
      description: "keeps a changeset's summary on one line",
      expected: `---\n"a": minor\n---\n\n${LONG_LINE}\n`,
      filePath: ".changeset/brave-cats-sing.md",
      text: `---\n"a": minor\n---\n\n${LONG_LINE}\n`,
    },
    {
      description: "keeps a changeset in a subfolder on one line",
      expected: `---\n"a": minor\n---\n\n${LONG_LINE}\n`,
      filePath: "apps/web/.changeset/brave-cats-sing.md",
      text: `---\n"a": minor\n---\n\n${LONG_LINE}\n`,
    },
    {
      description: "keeps a changelog's entries on one line",
      expected: `# a\n\n## 1.0.0\n\n### Minor Changes\n\n- ${LONG_LINE}\n`,
      filePath: "packages/a/CHANGELOG.md",
      text: `# a\n\n## 1.0.0\n\n### Minor Changes\n\n- ${LONG_LINE}\n`,
    },
    {
      description: "keeps a YAML file's folded scalar on one line",
      expected: `run: >-\n  ${LONG_LINE}\n`,
      filePath: ".github/workflows/ci.yml",
      text: `run: >-\n  ${LONG_LINE}\n`,
    },
  ])("$description", async ({ expected, filePath, text }) => {
    // Given - a line past 80 columns in a consumer that re-exports the base

    // When - Prettier formats it through the consumer's config
    const output = await scratch.format({ filePath, text });

    // Then - only Markdown that isn't a changeset or changelog is wrapped
    expect(output).toBe(expected);
  });

  test("a consumer can leave a folder's Markdown unwrapped", async () => {
    // Given - a consumer whose later override turns the wrap off for `skills/`
    const consumer = createScratch(
      [
        'import BASE, { OVERRIDES } from "{{src}}/index.ts";',
        "",
        "export default {",
        "  ...BASE,",
        "  overrides: [",
        "    ...OVERRIDES,",
        '    { files: "skills/**/*.md", options: { proseWrap: "preserve" } },',
        "  ],",
        "};",
        "",
      ].join("\n")
    );

    // When - Prettier formats a file inside the folder, and one outside it
    let inside: string;
    let outside: string;

    try {
      inside = await consumer.format({
        filePath: "skills/greet/SKILL.md",
        text: `${LONG_LINE}\n`,
      });

      outside = await consumer.format({
        filePath: "README.md",
        text: `${LONG_LINE}\n`,
      });
    } finally {
      consumer.remove();
    }

    // Then - the later override wins in its folder only
    expect(inside).toBe(`${LONG_LINE}\n`);
    expect(outside).toBe(`${WRAPPED_LINES.join("\n")}\n`);
  });

  test("its overrides are frozen down to their options", () => {
    // Given - the base's exported overrides

    // When - checking each override and the objects inside it
    const isEveryPartFrozen = OVERRIDES.every(
      (override) =>
        Object.isFrozen(override) &&
        Object.isFrozen(override.excludeFiles) &&
        Object.isFrozen(override.files) &&
        Object.isFrozen(override.options)
    );

    // Then - a consumer can't change them through a spread copy
    expect(isEveryPartFrozen).toBe(true);
  });

  test("its overrides and plugins are copies of the frozen exports", () => {
    // Given - the base config and its named exports

    // When - comparing them
    const isShared =
      CONFIG.overrides === OVERRIDES || CONFIG.plugins === PLUGINS;

    // Then - the config holds equal copies, and the exports can't change
    expect(isShared).toBe(false);
    expect(CONFIG.overrides).toStrictEqual(OVERRIDES);
    expect(CONFIG.plugins).toStrictEqual(PLUGINS);
    expect(Object.isFrozen(OVERRIDES)).toBe(true);
    expect(Object.isFrozen(PLUGINS)).toBe(true);
  });

  test.each(DROPPED_FILES)(
    "leaves $description to no parser",
    async ({ filePath, text }) => {
      // Given - a file the plugin claims but the base drops

      // When - Prettier infers its parser through the consumer's config
      const parser = await scratch.inferParser({ filePath, text });

      // Then - there is none, so Prettier skips the file
      expect(parser).toBeNull();
    }
  );

  test("its plugin keeps only the shell languages", async () => {
    // Given - the plugin's own languages, each sorted into kept or dropped
    const pluginLanguages = SH_PLUGIN.languages
      .map((language) => language.name)
      .toSorted();

    // When - reading the languages Prettier gets from the base's plugins
    const { languages } = await getSupportInfo({ plugins: [...PLUGINS] });

    const keptLanguages = languages
      .filter((language) =>
        language.parsers.some((parser) => ["dockerfile", "sh"].includes(parser))
      )
      .map((language) => language.name)
      .toSorted();

    // Then - every plugin language is sorted, and only the shell ones load
    expect(pluginLanguages).toStrictEqual(
      [...KEPT_LANGUAGES, ...DROPPED_LANGUAGES].toSorted()
    );

    expect(keptLanguages).toStrictEqual(KEPT_LANGUAGES.toSorted());
  });

  test("its shell languages match only these files", async () => {
    // Given - the base's plugins

    // When - reading what each language Prettier gets from them matches
    const { languages } = await getSupportInfo({ plugins: [...PLUGINS] });

    const matches = languages
      .filter((language) => KEPT_LANGUAGES.includes(language.name))
      .map(({ aliases, extensions, filenames, interpreters, name }) => ({
        aliases,
        extensions,
        filenames,
        interpreters,
        name,
      }));

    // Then - they're the plugin's own, less the names that aren't sh, so a
    // plugin release that adds one fails here
    expect(matches).toMatchInlineSnapshot(`
      [
        {
          "aliases": [
            "abuild",
            "apkbuild",
          ],
          "extensions": undefined,
          "filenames": [
            "APKBUILD",
          ],
          "interpreters": undefined,
          "name": "Alpine Abuild",
        },
        {
          "aliases": undefined,
          "extensions": [
            ".ebuild",
          ],
          "filenames": undefined,
          "interpreters": undefined,
          "name": "Gentoo Ebuild",
        },
        {
          "aliases": undefined,
          "extensions": [
            ".eclass",
          ],
          "filenames": undefined,
          "interpreters": undefined,
          "name": "Gentoo Eclass",
        },
        {
          "aliases": [
            "openrc",
          ],
          "extensions": undefined,
          "filenames": undefined,
          "interpreters": [
            "openrc-run",
          ],
          "name": "OpenRC runscript",
        },
        {
          "aliases": [
            "sh",
            "shell-script",
            "bash",
            "zsh",
            "envrc",
          ],
          "extensions": [
            ".sh",
            ".bash",
            ".bats",
            ".command",
            ".ksh",
            ".sbatch",
            ".sh.in",
            ".slurm",
            ".tool",
            ".trigger",
            ".zsh",
            ".zsh-theme",
          ],
          "filenames": [
            ".bash_aliases",
            ".bash_functions",
            ".bash_logout",
            ".bash_profile",
            ".bashrc",
            ".envrc",
            ".kshrc",
            ".profile",
            ".xinitrc",
            ".xsession",
            ".zlogin",
            ".zlogout",
            ".zprofile",
            ".zshenv",
            ".zshrc",
            "PKGBUILD",
            "bash_aliases",
            "bash_logout",
            "bash_profile",
            "bashrc",
            "gradlew",
            "kshrc",
            "mvnw",
            "profile",
            "xinitrc",
            "xsession",
            "zlogin",
            "zlogout",
            "zprofile",
            "zshenv",
            "zshrc",
          ],
          "interpreters": [
            "ash",
            "bash",
            "dash",
            "ksh",
            "mksh",
            "pdksh",
            "sh",
            "zsh",
          ],
          "name": "Shell",
        },
        {
          "aliases": undefined,
          "extensions": undefined,
          "filenames": undefined,
          "interpreters": undefined,
          "name": "husky",
        },
      ]
    `);
  });

  test("its plugin still parses a Dockerfile a consumer opts into", async () => {
    // Given - a consumer that sends Dockerfiles to the plugin's own parser
    const docker = createScratch(
      [
        'import BASE, { OVERRIDES } from "{{src}}/index.ts";',
        "",
        "export default {",
        "  ...BASE,",
        "  overrides: [",
        "    ...OVERRIDES,",
        '    { files: "Dockerfile", options: { parser: "dockerfile" } },',
        "  ],",
        "};",
        "",
      ].join("\n")
    );

    // When - Prettier formats a Dockerfile through it
    let output: string;

    try {
      output = await docker.format({
        filePath: "Dockerfile",
        text: "FROM node:26\nRUN   echo hi\n",
      });
    } finally {
      docker.remove();
    }

    // Then - the plugin's Dockerfile printer formats it
    expect(output).toBe("FROM node:26\nRUN echo hi\n");
  });

  test.each([
    {
      description: "a hook directly in `.husky/`",
      expected: true,
      filepath: "/repo/.husky/pre-commit",
    },
    {
      description: "a dotted file directly in `.husky/`",
      expected: false,
      filepath: "/repo/.husky/.gitignore",
    },
    {
      description: "a hook-named file outside `.husky/`",
      expected: false,
      filepath: "/repo/bin/pre-commit",
    },
  ])("its husky language takes $description: $expected", (row) => {
    // Given - the husky language the base's plugin passes on
    const [plugin] = PLUGINS;

    const husky =
      typeof plugin === "object" && !(plugin instanceof URL)
        ? plugin.languages?.find((language) => language.name === "husky")
        : undefined;

    // When - asking it whether it supports the file
    const isSupported = husky?.isSupported?.({ filepath: row.filepath });

    // Then - only a file with no dot, directly in `.husky/`, is husky's
    expect(isSupported).toBe(row.expected);
  });

  test("its plugin and that plugin's languages are frozen", () => {
    // Given - the base's one plugin
    const [plugin] = PLUGINS;

    // When - checking it, its languages and their name lists
    const isFrozen =
      typeof plugin === "object" &&
      !(plugin instanceof URL) &&
      Object.isFrozen(plugin) &&
      Object.isFrozen(plugin.languages) &&
      (plugin.languages ?? []).every(
        (language) =>
          Object.isFrozen(language) &&
          [
            language.aliases,
            language.extensions,
            language.filenames,
            language.interpreters,
          ]
            .filter((names) => names !== undefined)
            .every((names) => Object.isFrozen(names))
      );

    // Then - a consumer can't change them for every other config
    expect(isFrozen).toBe(true);
  });
});
