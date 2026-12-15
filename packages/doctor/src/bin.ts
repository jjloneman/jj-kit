#!/usr/bin/env node
import { runDoctor } from "./run.ts";

process.exitCode = runDoctor({
  argv: process.argv.slice(2),
  cwd: process.cwd(),
  env: process.env,
  stderr: (text) => process.stderr.write(text),
  stdout: (text) => process.stdout.write(text),
});
