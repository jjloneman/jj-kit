#!/usr/bin/env node
import { runCommitMsg } from "./run-commit-msg.ts";

process.exitCode = runCommitMsg({
  argv: process.argv.slice(2),
  cwd: process.cwd(),
  env: process.env,
});
