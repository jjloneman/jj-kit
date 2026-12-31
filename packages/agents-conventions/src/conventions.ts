/** One shared rule. */
export type Rule = {
  /**
   * The bullet's lines, wrapped as Prettier wraps them at 80 columns, with no
   * `- ` or indent.
   */
  lines: readonly string[];

  /** Its name within the section, which an `off` comment uses. */
  name: string;
};

/** A group of shared rules under one heading. */
export type Section = {
  /** The heading's text. */
  heading: string;

  /** Its name, which an `off` comment uses. */
  name: string;

  /** Its rules, in the order the block lists them. */
  rules: readonly Rule[];
};

/** The block's own heading. */
export const HEADING = "Shared conventions";

/** The bullet that opens the block, wrapped as a rule's lines are. */
export const INTRO: readonly string[] = [
  "`jj-kit-agents-conventions` writes this block, so don't edit it here. A rule",
  "outside it wins where the two conflict, and lint or a git hook may enforce",
  "more.",
];

/**
 * The shared conventions.
 *
 * - An `off` comment in a repo names a rule as `<section>/<rule>`, so renaming
 *   or removing one breaks each repo that switches it off.
 */
export const SECTIONS: readonly Section[] = [
  {
    heading: "Code",
    name: "code",
    rules: [
      {
        lines: [
          "**Weigh each change against the whole codebase**, without adding an",
          "abstraction, factory or barrel that a single call site doesn't justify.",
        ],
        name: "whole-codebase",
      },
      {
        lines: [
          "**Split a file or function that does several jobs** along a seam, and flag a",
          "file a change grows past about 600 lines.",
        ],
        name: "one-job",
      },
      {
        lines: [
          "**Keep a pure core:** logic doesn't call a platform API directly, and no",
          "module reads files or throws at import time.",
        ],
        name: "pure-core",
      },
      {
        lines: [
          "**Names say what a thing holds or does:** no `data`, `tmp`, `obj` or `utils`.",
        ],
        name: "names",
      },
      {
        lines: [
          "**Two or more parameters take one object with sorted keys**, or keyword",
          "arguments where the language has them.",
        ],
        name: "object-params",
      },
      {
        lines: [
          "**A number whose meaning isn't plain is a named constant** whose comment says",
          "where it comes from.",
        ],
        name: "named-constants",
      },
      {
        lines: [
          "**Derive types and name object types** rather than repeating or inlining them.",
        ],
        name: "derived-types",
      },
      {
        lines: [
          "**Never swallow an error:** handle it, or let it reach the caller with its",
          "reason.",
        ],
        name: "errors",
      },
      {
        lines: [
          '**American English** in prose, with units as words ("a 5-second default").',
        ],
        name: "american-english",
      },
    ],
  },
  {
    heading: "Comments",
    name: "comments",
    rules: [
      {
        lines: [
          "**Comment only why**, never what the code does, the current task, a PR or a",
          "caller.",
        ],
        name: "only-why",
      },
      {
        lines: [
          '**Mark a deliberate oddity where it is**, so nobody "fixes" it later.',
        ],
        name: "oddities",
      },
      {
        lines: ["**A doc comment on every function, type and constant.**"],
        name: "doc-comments",
      },
    ],
  },
  {
    heading: "Testing",
    name: "testing",
    rules: [
      {
        lines: [
          "**One scenario per test**, named for what happens, not for the function it",
          "calls.",
        ],
        name: "one-scenario",
      },
      {
        lines: [
          "**Mark each phase that carries meaning**, such as `// Given - a revoked key`,",
          "`// When - checking it` and `// Then - it's refused`.",
        ],
        name: "phases",
      },
      {
        lines: [
          "**Fabricated data only:** never real records, accounts or another repo's",
          "files, and never the network.",
        ],
        name: "fabricated-data",
      },
      {
        lines: [
          "**Prefer a temp folder and passed-in dependencies** to mocking the file",
          "system.",
        ],
        name: "temp-folder",
      },
      {
        lines: ["**Prove a new test can fail** by breaking the code once."],
        name: "prove-it-fails",
      },
      {
        lines: [
          "**Delete a branch nothing can reach** rather than exempting it from coverage.",
        ],
        name: "unreachable-branches",
      },
    ],
  },
  {
    heading: "Commits",
    name: "commits",
    rules: [
      {
        lines: [
          "**`<type>(<scope>): <gitmoji> <subject>`**, a Conventional Commit with a",
          "gitmoji after the colon.",
        ],
        name: "format",
      },
      {
        lines: [
          "**The subject is imperative and fully lowercase**, names and acronyms",
          "included, and a body is `-` bullets.",
        ],
        name: "subject",
      },
      {
        lines: ["**Never pass `--no-verify`** without the owner's approval."],
        name: "no-verify",
      },
    ],
  },
  {
    heading: "Issues and PRs",
    name: "issues",
    rules: [
      {
        lines: [
          "**Every change of yours has an issue**, whose title the PR takes, and which",
          "the PR body closes with `Closes #<n>`.",
        ],
        name: "issue-per-change",
      },
      {
        lines: [
          "**Branches are `<prefix>/gh-<n>-<slug>`**, with `feature/`, `bugfix/`,",
          "`release/`, or `chore/` for everything else.",
        ],
        name: "branches",
      },
      {
        lines: [
          "**Assign the repo's owner, and give the issue and its PR the same label.**",
          "Bugs use 🐞, never 🐛.",
        ],
        name: "assignee-and-label",
      },
      {
        lines: [
          "**Say in the PR how the change was verified**, and what wasn't run.",
        ],
        name: "verification",
      },
      {
        lines: [
          '**AI-written text on GitHub opens with this line**, with "comment" for',
          '"description" in a comment:',
          "`> **🤖 Disclaimer**: This description was generated with AI. (**Model**: _<model name and version>_)`",
        ],
        name: "ai-disclaimer",
      },
      {
        lines: [
          '**In a public repo, never name or link a private one:** write "a personal',
          'project".',
        ],
        name: "private-repos",
      },
    ],
  },
];
