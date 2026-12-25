/*
 * The reporter called directly, since coverage doesn't follow the child Vitest
 * that `vitest.test.ts` runs it in.
 */

import { describe, expect, test } from "vitest";

import NonEmptyReporter, {
  type ReportContext,
} from "../src/non-empty-reporter.ts";

/**
 * Makes the context of a finished report.
 *
 * @param files - The files it measured.
 * @returns The context.
 */
function makeContext(files: readonly string[]): ReportContext {
  return { getTree: () => ({ getRoot: () => ({ getChildren: () => files }) }) };
}

describe("NonEmptyReporter", () => {
  test("fails a run that measured no file", () => {
    // Given - a report with no file in it
    const context = makeContext([]);

    // When/Then - the reporter runs, and it says how to run the gate
    expect(() => {
      new NonEmptyReporter().execute(context);
    }).toThrow("coverage measured no file");
  });

  test("passes a run that measured one", () => {
    // Given - a report with one file in it
    const context = makeContext(["src/add.ts"]);

    // When/Then - the reporter runs, and it has nothing to say
    expect(() => {
      new NonEmptyReporter().execute(context);
    }).not.toThrow();
  });
});
