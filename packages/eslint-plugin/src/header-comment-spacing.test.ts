import { Linter, type Linter as LinterType, RuleTester } from "eslint";
import perfectionist from "eslint-plugin-perfectionist";
import tseslint from "typescript-eslint";
import { describe, expect, test } from "vitest";

import { HEADER_COMMENT_SPACING } from "./header-comment-spacing.ts";

/*
 * RuleTester calls `describe` and `it` itself, so hand it Vitest's.
 *
 * - The cases parse as TypeScript, so `import type` and `import x = require()`
 *   read as they do in a repo's own files.
 */
RuleTester.describe = describe;
RuleTester.it = test;
RuleTester.itOnly = test.only;

/** A one-row file in the differential corpus. */
type CorpusRow = {
  /** The statement after `body` that sorts above it, if any. */
  after: string;

  /** The file's first statement, after the comments. */
  body: string;

  /** Names the row in the test's title. */
  description: string;

  /**
   * Why the rule and the sorter disagree on purpose, if they do: a directive
   * that belongs to the import, so it moves with it, or a header the rule
   * reports where the sorter has nothing to move.
   */
  exemption?: "attached" | "nothing to move";

  /** The comment the rule reports, when it reports one. */
  header?: string;

  /** Everything before `body`: a shebang, a prologue and comments. */
  prefix: string;
};

/** A three-line header block, the shape the kit's files open with. */
const HEADER = "/*\n * The module's header.\n */";

/** The import every row's `after` sorts above, by default. */
const IMPORT_A = 'import a from "a";\n';

/** The import every row opens with, by default. */
const IMPORT_B = 'import b from "b";\n';

/** One report of the rule, the shape every invalid case expects. */
const MISSING = { messageId: "missing" };

/** The kit's `sort-imports` options, as `jj-kit-eslint-config` sets them. */
const SORT_IMPORTS: LinterType.RuleEntry = [
  "error",
  { newlinesInside: "ignore", order: "asc", type: "alphabetical" },
];

/** Runs the rule's cases, one Vitest test each, as TypeScript. */
const RULE_TESTER = new RuleTester({
  languageOptions: { parser: tseslint.parser },
});

/**
 * Every shape the differential tests read: each row's rule verdict must match
 * whether `sort-imports` moves the row's first comment, unless it names an
 * exemption.
 */
const CORPUS: CorpusRow[] = [
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a header right above the first import",
    header: HEADER,
    prefix: `${HEADER}\n`,
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a header with a blank line under it",
    prefix: `${HEADER}\n\n`,
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a header with a blank line of spaces under it",
    prefix: `${HEADER}\n  \n`,
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a one-line doc block",
    header: "/** Header. */",
    prefix: "/** Header. */\n",
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "two blocks stacked",
    header: HEADER,
    prefix: `/* License. */\n${HEADER}\n`,
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a license, a blank line, then a header",
    header: HEADER,
    prefix: `/* License. */\n\n${HEADER}\n`,
  },
  {
    after: 'import type { A } from "a";\n',
    body: IMPORT_B,
    description: "a type import sorting above",
    header: HEADER,
    prefix: `${HEADER}\n`,
  },
  {
    after: 'import type { A } from "a";\n',
    body: 'import type { B } from "b";\n',
    description: "a type import first",
    header: HEADER,
    prefix: `${HEADER}\n`,
  },
  {
    after: 'import a = require("a");\n',
    body: 'import b = require("b");\n',
    description: "an import-equals first",
    header: HEADER,
    prefix: `${HEADER}\n`,
  },
  {
    after: 'const a = require("a");\n',
    body: 'const b = require("b");\n',
    description: "a require first",
    header: HEADER,
    prefix: `${HEADER}\n`,
  },
  {
    after: 'const a = require("a");\n',
    body: 'const b = require("b");\n',
    description: "a require under a directive prologue",
    header: HEADER,
    prefix: `"use strict";\n${HEADER}\n`,
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a shebang above the header",
    header: HEADER,
    prefix: `#!/usr/bin/env node\n${HEADER}\n`,
  },
  {
    after: IMPORT_A.replaceAll("\n", "\r\n"),
    body: IMPORT_B.replaceAll("\n", "\r\n"),
    description: "CRLF line breaks",
    header: "/* Header. */",
    prefix: "/* Header. */\r\n",
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a U+2028 line break under the header",
    header: "/* Header. */",
    prefix: "/* Header. */\u2028",
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a header with a // line under it",
    header: HEADER,
    prefix: `${HEADER}\n// Why b loads first.\n`,
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a header with a next-line directive under it",
    header: HEADER,
    prefix: `${HEADER}\n// eslint-disable-next-line no-restricted-imports\n`,
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a header with a block @ts-expect-error under it",
    header: HEADER,
    prefix: `${HEADER}\n/* @ts-expect-error */\n`,
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a header whose prose names @ts-ignore",
    header: "/* Uses @ts-ignore below. */",
    prefix: "/* Uses @ts-ignore below. */\n",
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a @ts-nocheck block, which TypeScript reads only up top",
    header: "/* @ts-nocheck */",
    prefix: "/* @ts-nocheck */\n",
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "an istanbul ignore file block",
    header: "/* istanbul ignore file */",
    prefix: "/* istanbul ignore file */\n",
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a deno-lint-ignore-file block",
    header: "/* deno-lint-ignore-file */",
    prefix: "/* deno-lint-ignore-file */\n",
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a biome-ignore-all block",
    header: "/* biome-ignore-all lint: generated */",
    prefix: "/* biome-ignore-all lint: generated */\n",
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "an oxlint-disable block, which perfectionist doesn't stop at",
    header: "/* oxlint-disable no-console */",
    prefix: "/* oxlint-disable no-console */\n",
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a block eslint-disable-next-line",
    exemption: "attached",
    prefix: "/* eslint-disable-next-line no-restricted-imports */\n",
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a block oxlint-disable-next-line",
    exemption: "attached",
    prefix: "/* oxlint-disable-next-line no-console */\n",
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a starred doc @ts-ignore",
    exemption: "attached",
    prefix: "/** @ts-ignore */\n",
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a prettier-ignore block",
    exemption: "attached",
    prefix: "/* prettier-ignore */\n",
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a c8 ignore next block",
    exemption: "attached",
    prefix: "/* c8 ignore next */\n",
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a biome-ignore block",
    exemption: "attached",
    prefix: "/* biome-ignore lint/style: generated */\n",
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a deno-lint-ignore block",
    exemption: "attached",
    prefix: "/* deno-lint-ignore no-explicit-any */\n",
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a tslint:disable-next-line block",
    exemption: "attached",
    prefix: "/* tslint:disable-next-line */\n",
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a // header",
    exemption: "attached",
    prefix: "// The module's header.\n",
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "an eslint-disable block, where perfectionist stops",
    prefix: "/* eslint-disable no-console */\n",
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a header above an eslint-enable block",
    prefix: `${HEADER}\n/* eslint-enable */\n`,
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a header above an eslint-disable line",
    prefix: `${HEADER}\n// eslint-disable no-console -- legacy\n`,
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "an eslint-disable block with a justification",
    prefix: "/* eslint-disable -- generated */\n",
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "an eslint-disable block broken after the keyword",
    header: "/* eslint-disable\n   no-console */",
    prefix: "/* eslint-disable\n   no-console */\n",
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "an eslint-disable block with a tab after the keyword",
    header: "/* eslint-disable\tno-console */",
    prefix: "/* eslint-disable\tno-console */\n",
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a header above an eslint-enable block broken after it",
    header: "/* eslint-enable\n   no-console */",
    prefix: "/* Header. */\n/* eslint-enable\n   no-console */\n",
  },
  {
    after: 'const a = require("a");\n',
    body: 'const b = require("b");\n',
    description: "a doc comment on a require first",
    exemption: "attached",
    prefix: '/** @type {import("b").B} */\n',
  },
  {
    after: 'const a = require("a");\n',
    body: 'const b = require("b");\n',
    description: "a header above a doc comment on a require",
    header: HEADER,
    prefix: `${HEADER}\n/** @type {import("b").B} */\n`,
  },
  {
    after: 'const a = require("a");\n',
    body: 'const b = require("b");\n',
    description: "a @file doc comment above a require",
    header: "/** @file Loads the config. */",
    prefix: "/** @file Loads the config. */\n",
  },
  {
    after: IMPORT_A,
    body: IMPORT_B,
    description: "a block on the import's own line",
    prefix: "/* Header. */ ",
  },
  {
    after: IMPORT_A,
    body: 'const x = 1;\nimport b from "b";\n',
    description: "code before the first import",
    prefix: `${HEADER}\n`,
  },
  {
    after: IMPORT_A,
    body: "let b;\n",
    description: "a declaration with no value first",
    prefix: `${HEADER}\n`,
  },
  {
    after: IMPORT_A,
    body: "const b = load();\n",
    description: "a call of another function first",
    prefix: `${HEADER}\n`,
  },
  {
    after: IMPORT_A,
    body: "const b = require();\n",
    description: "a require with no argument first",
    prefix: `${HEADER}\n`,
  },
  {
    after: IMPORT_A,
    body: "const b = require(name);\n",
    description: "a require of a variable first",
    prefix: `${HEADER}\n`,
  },
  {
    after: IMPORT_A,
    body: "const b = factory.require();\n",
    description: "a method named require first",
    prefix: `${HEADER}\n`,
  },
  {
    after: "",
    body: IMPORT_B,
    description: "a sole import",
    exemption: "nothing to move",
    header: HEADER,
    prefix: `${HEADER}\n`,
  },
  {
    after: IMPORT_A,
    body: 'import "b";\n',
    description: "a side-effect import first, which the sorter never moves",
    exemption: "nothing to move",
    header: HEADER,
    prefix: `${HEADER}\n`,
  },
];

/**
 * Lints a file with the rule, `sort-imports` or both, fixing it unless told
 * not to.
 *
 * @returns the text, fixed or not, and what's left reported.
 */
function lint({
  code,
  rules,
  shouldFix = true,
}: {
  /** The file's text. */
  code: string;

  /** The rules to run, by ID. */
  rules: LinterType.RulesRecord;

  /** Whether to apply the fixes, so every report is left when it's `false`. */
  shouldFix?: boolean;
}): LinterType.FixReport {
  return new Linter({ configType: "flat" }).verifyAndFix(
    code,
    [
      {
        files: ["**/*.ts"],
        languageOptions: { parser: tseslint.parser },
        linterOptions: { reportUnusedDisableDirectives: "off" },
        plugins: {
          "jj-kit": {
            rules: { "header-comment-spacing": HEADER_COMMENT_SPACING },
          },
          perfectionist,
        },
        rules,
        settings: { perfectionist: { ignoreCase: true } },
      },
    ],
    { filename: "file.ts", fix: shouldFix }
  );
}

RULE_TESTER.run("header-comment-spacing", HEADER_COMMENT_SPACING, {
  invalid: [
    {
      code: `${HEADER}\nimport b from "b";`,
      errors: [{ ...MISSING, column: 1, endColumn: 4, endLine: 3, line: 1 }],
      name: "a header right above the first import, underlined whole",
      output: `${HEADER}\n\nimport b from "b";`,
    },
    {
      code: `/* License. */\n${HEADER}\nimport b from "b";`,
      errors: [{ ...MISSING, line: 2 }],
      name: "two stacked blocks, which the fix rewrites from the top",
      output: `/* License. */\n${HEADER}\n\nimport b from "b";`,
    },
    {
      code: `${HEADER}\n// eslint-disable-next-line no-console\nimport b from "b";`,
      errors: [{ ...MISSING, line: 1 }],
      name: "a next-line directive under the header, which stays with the import",
      output: `${HEADER}\n\n// eslint-disable-next-line no-console\nimport b from "b";`,
    },
    {
      code: '/* Header. */\r\nimport b from "b";',
      errors: [MISSING],
      name: "CRLF, which the fix keeps",
      output: '/* Header. */\r\n\r\nimport b from "b";',
    },
    {
      code: '/* Header. */  \nimport b from "b";',
      errors: [MISSING],
      name: "spaces after the header, which the fix leaves",
      output: '/* Header. */\n  \nimport b from "b";',
    },
    {
      code: '/* Header. */\u2028import b from "b";',
      errors: [MISSING],
      name: "a U+2028 line break, which the fix keeps",
      output: '/* Header. */\u2028\u2028import b from "b";',
    },
    {
      code: `#!/usr/bin/env node\n${HEADER}\nimport b from "b";`,
      errors: [{ ...MISSING, line: 2 }],
      name: "a shebang above the header",
      output: `#!/usr/bin/env node\n${HEADER}\n\nimport b from "b";`,
    },
    {
      code: `"use client";\n${HEADER}\nimport b from "b";`,
      errors: [{ ...MISSING, line: 2 }],
      name: "a directive prologue above the header",
      output: `"use client";\n${HEADER}\n\nimport b from "b";`,
    },
    {
      code: `${HEADER}\n/** The loader. */\nconst load = require("./load");`,
      errors: [{ ...MISSING, line: 1 }],
      name: "a header above a require's doc comment, which stays with it",
      output: `${HEADER}\n\n/** The loader. */\nconst load = require("./load");`,
    },
    {
      code: '/**\n * Loads the config.\n * @module config\n */\nconst load = require("./load");',
      errors: [{ ...MISSING, line: 1 }],
      name: "a @module tag on a later line of a require's doc comment",
      output:
        '/**\n * Loads the config.\n * @module config\n */\n\nconst load = require("./load");',
    },
  ],
  valid: [
    { code: "", name: "an empty file" },
    { code: `${HEADER}\n`, name: "a file holding only a header" },
    { code: `${HEADER}\n\nimport b from "b";`, name: "a blank line under it" },
    { code: 'import b from "b";', name: "no header" },
    { code: `${HEADER}\nrun();`, name: "a statement other than an import" },
    {
      code: '/** The loader. */\nconst load = require("./load");',
      name: "a doc comment on a require, which documents the constant",
    },
    {
      code: '/** Reads the @license field. */\nconst read = require("./read");',
      name: "a require's doc comment naming a file tag in its prose",
    },
    {
      code: '/** @type {import("@module/core").Core} */\nconst core = require("c");',
      name: "a require's doc comment naming a scoped package",
    },
    {
      code: '/** @module/core loads first. */\nconst core = require("c");',
      name: "a require's doc comment opening with a scoped package",
    },
    {
      code: '/**\n * Not a file tag.\n * @modules x\n */\nconst x = require("x");',
      name: "a require's doc comment with a longer tag on its own line",
    },
    {
      code: `"use strict";`,
      name: "a file holding only a directive prologue",
    },
  ],
});

describe("header-comment-spacing beside sort-imports", () => {
  test.each(CORPUS)(
    "$description: reports only where the sorter moves the header",
    ({ after, body, exemption, prefix }) => {
      // Given - a file whose `after` statement sorts above its first one
      const code = prefix + body + after;

      // When - the rule lints it, and the sorter alone fixes it
      const reports = lint({
        code,
        rules: { "jj-kit/header-comment-spacing": "error" },
        shouldFix: false,
      }).messages;
      const sorted = lint({
        code,
        rules: { "perfectionist/sort-imports": SORT_IMPORTS },
      }).output;

      // Then - the rule reports exactly where the sorter moved the header,
      // unless the two disagree on purpose
      const isMoved = !sorted.startsWith(prefix);
      const isReported = reports.length > 0;

      expect({ exemption, isReported }).toEqual({
        exemption,
        isReported: exemption === undefined ? isMoved : !isMoved,
      });
    }
  );

  test.each(
    CORPUS.flatMap(({ header, ...row }) =>
      header === undefined ? [] : [{ ...row, header }]
    )
  )(
    "$description: keeps the header first when both fix in one pass",
    ({ after, body, header, prefix }) => {
      // Given - a file the rule reports, whose imports also need sorting
      const code = prefix + body + after;

      // When - the rule and the sorter fix it together
      const { messages, output } = lint({
        code,
        rules: {
          "jj-kit/header-comment-spacing": "error",
          "perfectionist/sort-imports": SORT_IMPORTS,
        },
      });

      // Then - the header still opens the file, and nothing is left reported
      const headerEnd = prefix.indexOf(header) + header.length;
      expect(output.startsWith(prefix.slice(0, headerEnd))).toBe(true);
      expect(messages).toEqual([]);
    }
  );
});
