#!/usr/bin/env node
import { fetchTags } from "@jjloneman/jj-kit-doctor";

import { makeRunCommand } from "./command.ts";
import { makeAsk } from "./prompt.ts";
import { runCreate } from "./run-create.ts";

process.exitCode = await runCreate({
  argv: process.argv.slice(2),
  ask: makeAsk({ input: process.stdin, output: process.stdout }),
  cwd: process.cwd(),
  readTags: () => fetchTags({ env: process.env }),
  run: makeRunCommand(process.env),
  stderr: (text) => process.stderr.write(text),
  stdout: (text) => process.stdout.write(text),
  year: new Date().getFullYear(),
});
