#!/usr/bin/env node
import { runPreCommit } from "./run-pre-commit.ts";

process.exitCode = runPreCommit({
  argv: process.argv.slice(2),
  cwd: process.cwd(),
  env: process.env,
});
