#!/usr/bin/env node
import { runAgentsSize } from "./run-agents-size.ts";

process.exitCode = runAgentsSize({
  argv: process.argv.slice(2),
  cwd: process.cwd(),
  env: process.env,
  stderr: (line) => process.stderr.write(`${line}\n`),
  stdout: (line) => process.stdout.write(`${line}\n`),
});
