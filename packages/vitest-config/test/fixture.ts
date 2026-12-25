/*
 * Scratch repos for the tests, under the OS temp folder, from fabricated
 * files, and the real Vitest run over them with this package's source.
 */

import { spawnSync } from "node:child_process";
import {
  existsSync,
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

/** This package's folder, whose `node_modules` holds Vitest. */
const PACKAGE_DIR: string = path.resolve(import.meta.dirname, "..");

/** A module with one function, which {@link ADD_TEST} covers. */
export const ADD = `export function add(a: number, b: number): number {
  return a + b;
}
`;

/** A passing test that covers {@link ADD}, in the file beside it. */
export const ADD_TEST = `import { expect, test } from "vitest";
import { add } from "./add.ts";

test("adds", () => {
  expect(add(1, 2)).toBe(3);
});
`;

/** A test that fails whenever it runs. */
export const STRAY_TEST = `import { test } from "vitest";

test("stray", () => {
  throw new Error("the stray test ran");
});
`;

/** A module no test imports. */
export const UNTESTED = `export function double(value: number): number {
  return value * 2;
}
`;

/** One run of Vitest. */
export type Run = {
  /** The exit code. */
  code: null | number;

  /** The files coverage measured, from the repo's root, sorted. */
  measured: string[];

  /** Everything it printed. */
  output: string;
};

/** One file's entry in `coverage-summary.json`. */
type Summary = Record<string, unknown>;

/** Every scratch repo made so far. */
const MADE: string[] = [];

/**
 * Makes a scratch repo that resolves this package's own dependencies.
 *
 * @param files - Its files' text, by path from its root.
 * @returns The root's absolute path.
 */
export function makeRepo(files: Record<string, string>): string {
  // Real, since macOS's temp folder is a link and Vitest reports real paths.
  const root = realpathSync(
    mkdtempSync(path.join(tmpdir(), "jj-kit-vitest-config-"))
  );

  MADE.push(root);

  symlinkSync(
    path.join(PACKAGE_DIR, "node_modules"),
    path.join(root, "node_modules")
  );

  for (const [file, text] of Object.entries({
    "package.json": '{ "type": "module" }',
    ...files,
  })) {
    const target = path.join(root, file);

    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, text);
  }

  return root;
}

/** Removes every scratch repo made so far. */
export function removeRepos(): void {
  for (const root of MADE.splice(0)) {
    rmSync(root, { force: true, recursive: true });
  }
}

/**
 * Runs the real Vitest once, with coverage.
 *
 * @returns What it did.
 */
export function runVitest({
  args = [],
  cwd,
  root,
}: {
  /** More arguments for `vitest run`. */
  args?: string[];

  /** Where to start it, from the root; the root when left out. */
  cwd?: string;

  /** The repo's root. */
  root: string;
}): Run {
  const { status, stderr, stdout } = spawnSync(
    path.join(PACKAGE_DIR, "node_modules/.bin/vitest"),
    [
      "run",
      "--coverage",
      "--config",
      path.join(root, "vitest.config.ts"),
      ...args,
    ],
    { cwd: path.join(root, cwd ?? ""), encoding: "utf8", env: cleanEnv() }
  );

  const summary = path.join(root, "coverage/coverage-summary.json");

  const measured = existsSync(summary)
    ? Object.keys(JSON.parse(readFileSync(summary, "utf8")) as Summary)
        .filter((file) => file !== "total")
        .map((file) => path.relative(root, file))
        .toSorted()
    : [];

  return { code: status, measured, output: stdout + stderr };
}

/**
 * Writes a `vitest.config.ts` that calls this package's source.
 *
 * @param options - The source of `createConfig`'s options, without `root`.
 * @returns The config's source.
 */
export function toConfig(options: string): string {
  const source = JSON.stringify(path.join(PACKAGE_DIR, "src/index.ts"));

  return `import { createConfig } from ${source};

export default createConfig({ root: import.meta.dirname, ${options} });
`;
}

/**
 * Copies the environment without what the outer Vitest sets, so the inner one
 * runs as it would from a shell.
 *
 * @returns The copy, with colors off.
 */
function cleanEnv(): NodeJS.ProcessEnv {
  return {
    ...Object.fromEntries(
      Object.entries(process.env).filter(
        ([name]) => !/^(?:VITEST|FORCE_COLOR|NODE_ENV$|TEST$)/u.test(name)
      )
    ),
    NO_COLOR: "1",
  };
}
