/*
 * Scratch git repos for the hooks' tests, under the OS temp folder.
 *
 * - Every `GIT_*` variable is dropped, so a test run from inside a hook never
 *   reaches jj-kit's own repo, and global and system config are ignored, so
 *   the owner's signing or hooks settings don't apply.
 *
 * - `node_modules` links to this package's own, so the real ESLint and
 *   Prettier run, as a consumer's install would provide them.
 */

import { execFileSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/** One scratch repo and its helpers. */
export type Repo = {
  /** The environment its git calls and the hooks run with. */
  env: NodeJS.ProcessEnv;

  /**
   * Runs git in the repo.
   *
   * @returns what git wrote to stdout.
   */
  git: (...args: string[]) => string;

  /**
   * Reads a file on disk.
   *
   * @returns its contents.
   */
  read: (filePath: string) => string;

  /** Removes the repo. */
  remove: () => void;

  /** Its absolute path. */
  root: string;

  /**
   * Reads a file's staged copy.
   *
   * @returns its contents in the index.
   */
  staged: (filePath: string) => string;

  /**
   * Reads a file's mode in the index.
   *
   * @returns the mode, such as `100755`.
   */
  stagedMode: (filePath: string) => string;

  /** Writes a file, creating its folder. */
  write: (file: WrittenFile) => void;
};

/** A file a test writes into the repo. */
export type WrittenFile = {
  /** Its path, relative to the repo root. */
  filePath: string;

  /** Whether it gets the executable bit. */
  isExecutable?: boolean;

  /** Its contents. */
  text: string;
};

/** This package's own install, which holds okf-tools, ESLint and Prettier. */
export const NODE_MODULES: string = path.resolve(
  import.meta.dirname,
  "../node_modules"
);

/**
 * The ESLint config every scratch repo gets: two fixable rules, one of which
 * adds lines, one that isn't fixable, one warning, and an ignored folder.
 */
const ESLINT_CONFIG = `export default [
  {
    files: ["**/*.js"],
    rules: {
      "arrow-body-style": "error",
      "no-alert": "warn",
      "no-debugger": "error",
      "prefer-const": "error",
    },
  },
  { ignores: ["ignored/**"] },
];
`;

/** The environment every scratch repo runs with. */
const ENV: NodeJS.ProcessEnv = {
  ...Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_"))
  ),
  GIT_AUTHOR_EMAIL: "test@example.com",
  GIT_AUTHOR_NAME: "Test",
  GIT_COMMITTER_EMAIL: "test@example.com",
  GIT_COMMITTER_NAME: "Test",
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
};

/**
 * Creates a scratch repo holding the ESLint config and `.prettierignore`,
 * committed, with `node_modules` linked and gitignored.
 *
 * @param isToolsLinked - whether `node_modules` is linked, so the tools are
 *   installed.
 * @returns the repo's helpers.
 */
export function createRepo(isToolsLinked = true): Repo {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "jj-kit-hooks-")));

  /**
   * Runs git in the repo.
   *
   * @param args - git's arguments.
   * @returns what it prints.
   */
  function git(...args: string[]): string {
    return execFileSync("git", ["--literal-pathspecs", ...args], {
      cwd: root,
      encoding: "utf8",
      env: ENV,
      stdio: ["pipe", "pipe", "pipe"],
    });
  }

  /** Writes a file, making its folders. */
  function write({ filePath, isExecutable = false, text }: WrittenFile): void {
    const absolutePath = path.join(root, filePath);

    mkdirSync(path.dirname(absolutePath), { recursive: true });
    writeFileSync(absolutePath, text);
    chmodSync(absolutePath, isExecutable ? 0o755 : 0o644);
  }

  /**
   * Reads a file's entry in the index.
   *
   * @param filePath - its path, relative to the root.
   * @returns the entry, or an empty string when it has none.
   */
  function stagedEntry(filePath: string): string {
    return git("ls-files", "--stage", "--", filePath);
  }

  git("init", "--quiet", "--initial-branch=main");
  write({ filePath: "eslint.config.mjs", text: ESLINT_CONFIG });
  write({ filePath: ".prettierignore", text: "ignored/\n" });
  write({ filePath: ".gitignore", text: "node_modules\n" });

  if (isToolsLinked) {
    symlinkSync(NODE_MODULES, path.join(root, "node_modules"));
  }

  git("add", ".");
  git("commit", "--quiet", "--message=init");

  return {
    env: ENV,
    git,
    read: (filePath) => readFileSync(path.join(root, filePath), "utf8"),
    remove: () => {
      rmSync(root, { force: true, recursive: true });
    },
    root,

    // By SHA, since `:<path>` misreads a name such as `:0:x`.
    staged: (filePath) =>
      git("cat-file", "blob", stagedEntry(filePath).split(" ")[1] ?? ""),
    stagedMode: (filePath) => stagedEntry(filePath).split(" ")[0] ?? "",
    write,
  };
}
