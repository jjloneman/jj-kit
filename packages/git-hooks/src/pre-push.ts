#!/usr/bin/env node
import { text } from "node:stream/consumers";

import { runPrePush } from "./run-pre-push.ts";

process.exitCode = await runPrePush({
  argv: process.argv.slice(2),
  cwd: process.cwd(),
  env: process.env,

  // A stream, since `readFileSync(0)` throws EAGAIN once Node has made
  // stdin non-blocking and git is still writing a long ref list.
  readRefs: () => text(process.stdin),
});
