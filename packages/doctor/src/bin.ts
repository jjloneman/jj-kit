#!/usr/bin/env node
import { inspect } from "node:util";

import { runDoctor } from "./run.ts";

/**
 * The exit code for a crash: never 1, which Node would exit with for an
 * uncaught error, since under `--check` 1 means a piece is missing.
 */
const EXIT_CRASH = 2;

try {
  process.exitCode = runDoctor({
    argv: process.argv.slice(2),
    cwd: process.cwd(),
    env: process.env,
    stderr: (text) => process.stderr.write(text),
    stdout: (text) => process.stdout.write(text),
  });
} catch (error: unknown) {
  process.stderr.write(`${inspect(error)}\n`);
  process.exitCode = EXIT_CRASH;
}
