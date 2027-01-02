import { PassThrough } from "node:stream";
import { text } from "node:stream/consumers";
import { describe, expect, test, vi } from "vitest";

import { makeAsk } from "./prompt.ts";

/** An input that says it's a terminal. */
class Terminal extends PassThrough {
  isTTY = true;
}

describe("makeAsk", () => {
  test("gives nothing to ask with when there's no terminal", () => {
    // When/Then - the input is a plain stream
    expect(
      makeAsk({ input: new PassThrough(), output: new PassThrough() })
    ).toBeUndefined();
  });

  test.each([
    { description: "a yes", expected: true, line: "y" },
    { description: "a loud yes with spaces", expected: true, line: " YES " },
    { description: "a no", expected: false, line: "n" },
    { description: "a spelled-out no", expected: false, line: "No" },
  ])("takes $description for an answer", async ({ expected, line }) => {
    // Given - someone at a terminal
    const input = new Terminal();
    const answer = makeAsk({ input, output: new PassThrough() })?.("Public?");

    // When - they answer
    input.write(`${line}\n`);

    // Then - it's read whatever its case and spaces
    await expect(answer).resolves.toBe(expected);
  });

  test("asks again until it's a yes or a no", async () => {
    // Given - someone at a terminal
    const input = new Terminal();
    const output = new PassThrough();
    const answer = makeAsk({ input, output })?.("Public?");

    // When - they only press Return, then answer
    input.write("\n");

    await vi.waitFor(() => {
      expect(output.readableLength).toBeGreaterThan("Public? (y/n) ".length);
    });

    input.write("y\n");

    // Then - the question was asked twice
    await expect(answer).resolves.toBe(true);
    output.end();

    await expect(text(output)).resolves.toBe("Public? (y/n) Public? (y/n) ");
  });

  test("stops when the terminal closes", async () => {
    // Given - someone at a terminal
    const input = new Terminal();
    const answer = makeAsk({ input, output: new PassThrough() })?.("Public?");

    // When - they press Ctrl-D
    input.end();

    // Then - it doesn't wait for good
    await expect(answer).rejects.toThrow("stopped; nothing was written");
  });
});
