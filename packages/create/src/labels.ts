/** A label for issues and pull requests. */
export type Label = {
  /** Its color, as six hex digits. */
  color: string;

  /** What it's for. */
  description: string;

  /** Its name, opening with an emoji. */
  name: string;

  /** The label GitHub gives each new repo that it takes the place of. */
  replaces?: string;
};

/** The labels every repo gets: jj-kit's own, less the ones only it uses. */
export const LABELS: readonly Label[] = [
  {
    color: "a2eeef",
    description: "New feature or request",
    name: "✨ feature",
    replaces: "enhancement",
  },
  {
    color: "d73a4a",
    description: "Something isn't working",
    name: "🐞 bug",
    replaces: "bug",
  },
  {
    color: "0075ca",
    description: "Improvements or additions to documentation",
    name: "📝 documentation",
    replaces: "documentation",
  },
  {
    color: "0366d6",
    description: "Dependency-related updates",
    name: "📦 dependencies",
  },
  {
    color: "0e8a16",
    description: "Version PRs opened by changesets",
    name: "🚀 release",
  },
  {
    color: "000000",
    description: "CI, GitHub Actions, and Renovate workflow changes",
    name: "🤖 ci",
  },
  {
    color: "bfd4f2",
    description: "Config, tooling, and housekeeping",
    name: "🔧 tooling",
  },
  {
    color: "5319e7",
    description: "Parent issue tracking sub-issues",
    name: "🗺️ tracking",
  },
  {
    color: "cfd3d7",
    description: "This issue or pull request already exists",
    name: "🔁 duplicate",
    replaces: "duplicate",
  },
  {
    color: "d876e3",
    description: "Further information is requested",
    name: "❓ question",
    replaces: "question",
  },
  {
    color: "e4e669",
    description: "This doesn't seem right",
    name: "❌ invalid",
    replaces: "invalid",
  },
  {
    color: "ffffff",
    description: "This will not be worked on",
    name: "🚫 wont-fix",
    replaces: "wontfix",
  },
];
