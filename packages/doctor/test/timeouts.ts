/*
 * How long this package's tests, and the processes they start, may take.
 */

/** How long a process has less than its test, in milliseconds: 10 seconds. */
const MARGIN_MS = 10_000;

/**
 * How long a test may take, in milliseconds: 60 seconds.
 *
 * - The slowest run git many times in scratch repos. At a load average of
 *   140 on an 8-core Mac, one took 6.9 seconds, past Vitest's 5-second default.
 *
 * - It's the limit `jj-kit-git-hooks`' tests allow, which run real git too.
 */
export const TEST_TIMEOUT_MS = 60_000;

/**
 * How long a process a test starts may take before it's killed, in
 * milliseconds.
 *
 * - One that never exits would block the test for good, since Vitest checks a
 *   synchronous test's deadline only once it returns.
 *
 * - Kill it with SIGKILL, since a synchronous call goes on waiting for a
 *   process that ignores the default SIGTERM.
 */
export const PROCESS_TIMEOUT_MS: number = TEST_TIMEOUT_MS - MARGIN_MS;
