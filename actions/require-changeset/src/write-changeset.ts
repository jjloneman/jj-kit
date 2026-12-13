import { writeChangeset } from "./writer.ts";

/*
 * jj-kit's own Renovate runs this file as a post-upgrade task, with the
 * branch's name and its updated dependencies' names as arguments; see
 * docs/decisions/renovate-changeset.md.
 *
 * - Setting `process.exitCode`, rather than calling `process.exit()`, lets
 *   the output flush before Node exits.
 */
process.exitCode = writeChangeset(process.argv.slice(2));
