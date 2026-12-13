import { afterEach, describe, expect, test, vi } from "vitest";

import { writeChangeset } from "./writer.ts";

vi.mock(import("./writer.ts"), () => ({ writeChangeset: vi.fn(() => 1) }));

describe("write-changeset", () => {
  afterEach(() => {
    process.exitCode = undefined;
  });

  test("writes the changeset and exits with its code", async () => {
    // Given - a writer that returns 1.

    // When - the entry point loads.
    await import("./write-changeset.ts");

    // Then - it passed the arguments after the script and kept its code.
    expect(writeChangeset).toHaveBeenCalledWith(process.argv.slice(2));
    expect(process.exitCode).toBe(1);
  });
});
