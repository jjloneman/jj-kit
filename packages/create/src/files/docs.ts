import { type NewFile, type NewRepo, OWNER_NAME } from "./repo.ts";

/** Claude's own instructions, which only import the shared ones. */
const CLAUDE = `@AGENTS.md

# 🤖 CLAUDE.md

- **[AGENTS.md](AGENTS.md) is the single source of this repo's conventions**,
  imported above.
- **This file holds only what is specific to Claude**, so don't restate
  AGENTS.md here.
`;

/**
 * Builds the documents, the license among them for a public repo.
 *
 * @param repo - The new repo.
 * @returns The files.
 */
export function buildDocs(repo: NewRepo): NewFile[] {
  return [
    { path: "AGENTS.md", text: buildAgents(repo) },
    { path: "CLAUDE.md", text: CLAUDE },
    { path: "README.md", text: buildReadme(repo) },
    ...(repo.answers.isPublic
      ? [{ path: "LICENSE", text: buildLicense(repo) }]
      : []),
  ];
}

/**
 * Builds `AGENTS.md`, without the shared conventions, which the kit's own
 * command adds on the first `pnpm check`.
 *
 * @param repo - The new repo.
 * @returns The file's text.
 */
function buildAgents({
  answers: { hasCode, isPublic, isPublished },
  repoName,
}: NewRepo): string {
  const layout = hasCode
    ? `
## 🗂️ Project layout

- \`src/\` — the code, each module with its \`<name>.test.ts\` beside it.
`
    : "";

  const coverage = hasCode
    ? `- **\`pnpm test:coverage\` holds the tests to 100%** of statements, branches,
  functions and lines.
`
    : "";

  const ruleset = isPublic
    ? `- **\`main\` is protected** by
  [.github/rulesets/main.json](.github/rulesets/main.json), which requires every
  CI job by its display name, so a renamed job is renamed there too.
`
    : "";

  const release = isPublished
    ? "publishes it to npm"
    : "tags it and opens a GitHub Release";

  return `# 🤖 AGENTS.md

- Conventions for any AI agent (or human) working in this repo.
- Read top to bottom before editing.

## 🎯 Purpose of this repo

- **${repoName}**: say here what it's for.
${layout}
## ✅ Pre-commit checks

- **Run \`pnpm check\` before committing**: every gate CI runs, fixing what it
  can, so read the diff after.
${coverage}- **The tooling comes from [jj-kit](https://github.com/jjloneman/jj-kit)**, so
  change a shared rule there, not here; \`pnpm kit:check\` fails when a piece of
  it is missing.

## 🚀 Releases

- **Every PR adds a changeset**: \`pnpm changeset\` for a change that's released,
  or \`pnpm changeset --empty\` for one that isn't.
- **Merging the version PR releases it**, and ${release}.
- **Never bump a version or make a tag by hand**; the version PR owns both.
${ruleset === "" ? "" : `\n## 🤖 CI\n\n${ruleset}`}`;
}

/**
 * Builds the MIT license.
 *
 * @param repo - The new repo.
 * @returns The file's text.
 */
function buildLicense({ year }: NewRepo): string {
  return `MIT License

Copyright (c) ${String(year)} ${OWNER_NAME}

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;
}

/**
 * Builds the README, without its badges, which the kit's own command adds on
 * the first `pnpm check`.
 *
 * @param repo - The new repo.
 * @returns The file's text.
 */
function buildReadme({
  answers: { isPublished },
  packageName,
  repoName,
}: NewRepo): string {
  const install = isPublished
    ? `
## 📦 Install

- Needs Node 26 or later.

\`\`\`sh
pnpm add ${packageName}
\`\`\`
`
    : "";

  return `# ${isPublished ? packageName : repoName}

- Say here what ${repoName} is, in a line or two.

## 📖 Table of contents

${isPublished ? "- [📦 Install](#-install)\n" : ""}- [🛠️ Development](#️-development)
${install}
## 🛠️ Development

- **\`pnpm install\`** installs the tools and turns on the git hooks.
- **\`pnpm check\`** runs every check CI does, fixing what it can.
- [AGENTS.md](AGENTS.md) has the repo's conventions.
`;
}
