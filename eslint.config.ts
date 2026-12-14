import type { Linter } from "eslint";

import { createConfig } from "@jjloneman/jj-kit-eslint-config";
import kitPlugin from "@jjloneman/jj-kit-eslint-plugin";
import { createHash } from "node:crypto";
import { globSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * Builds a version for a plugin loaded from source: `base`, then a short hash
 * of the source as SemVer build metadata.
 *
 * - ESLint's cache keys a plugin by its `meta` name and version, which stay
 *   the same while the source changes, so `.eslintcache` would serve an
 *   unchanged file's old verdict after a rule edit; the hash changes the key
 *   whenever the source does.
 *
 * - Any build metadata already on `base` is dropped first, so a config that
 *   ESLint loads twice in one process, as an editor's server may, still gets
 *   one hash.
 *
 * - Test files are left out, since editing one changes no rule.
 *
 * @returns the version, such as `0.0.0+1a2b3c4d5e6f`.
 */
function sourceVersion({
  base,
  pattern,
}: {
  /** The plugin's own version, such as `0.0.0`. */
  base: string;

  /** A glob of the plugin's source files, relative to the repo root. */
  pattern: string;
}): string {
  const hash = createHash("sha256")
    .update(
      globSync(pattern, { cwd: import.meta.dirname })
        .filter((file) => !file.endsWith(".test.ts"))
        .sort()
        .map((file) =>
          readFileSync(path.join(import.meta.dirname, file), "utf8")
        )
        .join("\0")
    )
    .digest("hex")
    .slice(0, 12);

  return `${base.replace(/\+.*$/u, "")}+${hash}`;
}

/*
 * The kit's config and plugin resolve to their `src/` in the workspace, whose
 * `exports` name the source until `publishConfig` swaps in `dist/` on pack,
 * so linting never needs a build.
 *
 * - The plugin's version names that source: it's rewritten on the one plugin
 *   object, rather than on a copy, since the config registers that object as
 *   `jj-kit`, and ESLint refuses two different objects under one key.
 */
kitPlugin.meta.version = sourceVersion({
  base: kitPlugin.meta.version,
  pattern: "packages/eslint-plugin/src/**/*.ts",
});

const CONFIG: Linter.Config[] = [
  ...createConfig({
    // `jj-kit-tsconfig`'s bases, which `tsc` reads with comments.
    jsoncFiles: ["packages/tsconfig/{base,bundler,lib,node}.json"],
    tsconfigRootDir: import.meta.dirname,
    vitest: true,
  }),

  /*
   * `.github/workflows/actions.lock` pins every action the workflows use, so
   * a workflow's `uses:` may be an exact tag.
   *
   * - `check-action-pins.sh` skips the same tags in the same files while the
   *   lockfile is tracked, and the `🔒 Actions lockfile` job checks them.
   *
   * - It also locks the steps of `scorecard.yml`, the kit's reusable workflow,
   *   for every repo that calls it, since a called workflow's steps are locked
   *   by the lockfile of the repo that defines it.
   */
  {
    files: [".github/workflows/*.{yml,yaml}"],
    rules: { "jj-kit/pinned-uses": ["error", { lockfile: true }] },
  },
];

export default CONFIG;
