import type { TestProjectConfiguration, ViteUserConfig } from "vitest/config";

import { existsSync, globSync, readFileSync } from "node:fs";
import path from "node:path";

import { createConfig } from "./packages/vitest-config/src/index.ts";

/** The repo's root, which holds this file. */
const ROOT: string = import.meta.dirname;

/*
 * Each package and action is its own Vitest project, named after its package.
 *
 * - Found by its `package.json`, so a leftover folder holding only
 *   gitignored `node_modules` or `dist` after a branch switch isn't mistaken
 *   for a package.
 *
 * - Written out rather than given to Vitest as a folder, since a folder's
 *   project runs any `*.test.ts` in it, fixtures included.
 */
const PROJECTS: TestProjectConfiguration[] = globSync(
  ["actions/*/package.json", "packages/*/package.json"],
  { cwd: ROOT }
).map((manifest) => toProject(path.join(ROOT, path.dirname(manifest))));

const CONFIG: ViteUserConfig = createConfig({
  projects: PROJECTS,
  root: ROOT,
  sources: ["{actions,packages}/*/src/**/*.ts"],
});

/**
 * Describes one package's or action's project.
 *
 * @param dir - Its folder's absolute path.
 * @returns The project, on top of the folder's own `vitest.config.ts` when it
 *   needs more than the defaults.
 */
function toProject(dir: string): TestProjectConfiguration {
  const { name } = JSON.parse(
    readFileSync(path.join(dir, "package.json"), "utf8")
  ) as { name: string };

  const ownConfig = path.join(dir, "vitest.config.ts");

  return {
    extends: existsSync(ownConfig) ? ownConfig : false,
    root: dir,
    test: { include: ["{src,test}/**/*.test.ts"], name },
  };
}

export default CONFIG;
