import { existsSync } from 'node:fs';
import type { TestContext } from 'vitest';

/** Where each benchmark keeps its last run, in the package timed: `test-reports/` is never committed. */
const LAST_RUNS = 'test-reports/bench';

/**
 * Times a piece of work, and sets it beside its last run on this machine when there is one: run on
 * main, then on a branch, it says how much faster or slower the branch is. This run is kept for the next.
 *
 * @param bench - The test's `bench`.
 * @param name - What is timed, unique among the benchmarks: its last run is kept by it.
 * @param work - The work.
 */
export const benchAgainstLastRun = async (bench: TestContext['bench'], name: string, work: () => void): Promise<void> => {
  const kept = `${LAST_RUNS}/${name.replaceAll(/[^a-z0-9]+/gi, '-').toLowerCase()}.json`;
  const now = bench(name, { writeResult: kept }, work);
  // `pnpm test-bench` runs in the package timed, where its runs are kept.
  if (existsSync(kept)) await bench.compare(bench.from(`${name}, last run`, kept), now);
  else await now.run();
};
