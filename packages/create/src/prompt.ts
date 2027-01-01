import { createInterface } from "node:readline/promises";

import type { Ask } from "./answers.ts";

import { CreateError } from "./errors.ts";

/** A terminal's input, or a stream standing in for one. */
type Input = {
  /** Whether it's a terminal. */
  isTTY?: boolean;
} & NodeJS.ReadableStream;

/** What counts as yes. */
const YES = ["y", "yes"];

/** What counts as no. */
const NO = ["n", "no"];

/**
 * Makes the function that asks yes or no questions.
 *
 * - It asks again until it gets one or the other, since a default would pick a
 *   public or a private repo for someone who only pressed Return.
 *
 * @returns The function, or nothing when the input isn't a terminal.
 */
export function makeAsk({
  input,
  output,
}: {
  /** Where answers come from. */
  input: Input;

  /** Where questions go. */
  output: NodeJS.WritableStream;
}): Ask | undefined {
  if (input.isTTY !== true) {
    return undefined;
  }

  return async (question) => {
    const lines = createInterface({ input, output });

    // Ctrl-C or Ctrl-D, without which the question would wait for good.
    const stopped = new Promise<never>((_resolve, reject) => {
      lines.once("close", () => {
        reject(new CreateError("stopped; nothing was written"));
      });
    });

    try {
      for (;;) {
        const line = await Promise.race([
          lines.question(`${question} (y/n) `),
          stopped,
        ]);

        const answer = line.trim().toLowerCase();

        if (YES.includes(answer) || NO.includes(answer)) {
          return YES.includes(answer);
        }
      }
    } finally {
      lines.close();
    }
  };
}
