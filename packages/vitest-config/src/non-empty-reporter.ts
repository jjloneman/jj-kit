/*
 * A coverage reporter that prints nothing and fails a run that measured no
 * file.
 *
 * - Vitest gives such a run `Unknown%`, which passes a 100% threshold.
 *
 * - It catches what no check of the config can, such as `--project <name>`,
 *   which resolves the coverage globs against that project's own root.
 *
 * - Vitest loads it by path, from the entry `createConfig` adds to
 *   `coverage.reporter`.
 */

/** The part of a coverage report's context this reads. */
export type ReportContext = {
  /** Arranges the measured files as a tree. */
  getTree: (summarizer: "flat") => {
    /** Reads the tree's root, whose children are the measured files. */
    getRoot: () => {
      /** Reads the measured files. */
      getChildren: () => readonly unknown[];
    };
  };
};

/** The reporter, which Vitest creates and runs once a coverage run. */
export default class NonEmptyReporter {
  /**
   * Fails the run when no file was measured.
   *
   * @param context - The finished report.
   */
  execute(context: ReportContext): void {
    if (context.getTree("flat").getRoot().getChildren().length === 0) {
      throw new Error(
        "jj-kit-vitest-config: coverage measured no file, so the 100% gate " +
          "checked nothing. Run it over the whole repo, with no --project."
      );
    }
  }
}
