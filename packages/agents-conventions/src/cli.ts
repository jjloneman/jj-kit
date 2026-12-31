#!/usr/bin/env node
import { runAgentsConventions } from "./run-agents-conventions.ts";

process.exitCode = runAgentsConventions({
  argv: process.argv.slice(2),
  cwd: process.cwd(),
  stderr: (line) => process.stderr.write(`${line}\n`),
  stdout: (line) => process.stdout.write(`${line}\n`),
});
