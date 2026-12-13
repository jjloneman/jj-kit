#!/usr/bin/env node
import { runReadmeBadges } from "./run.ts";

process.exitCode = runReadmeBadges({
  argv: process.argv.slice(2),
  cwd: process.cwd(),
  stderr: (text) => process.stderr.write(text),
  stdout: (text) => process.stdout.write(text),
});
