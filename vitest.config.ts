import { defineConfig } from 'vitest/config';

/**
 * Every project's tests in one run. Each package keeps its tests beside its code, in `test/`, with a
 * `vitest.config.ts` of its own (`pnpm --filter @raillineage/map test-unit` runs one), `packages/engine`
 * among them with each city's own facts (`test/cities/`), and so does each app in `apps/`; each takes its
 * projects from `projectsOf`, so a file's name picks its environment in all of them.
 */
export default defineConfig({
  test: {
    projects: ['packages/*/vitest.config.ts', 'apps/*/vitest.config.ts'],
    coverage: {
      provider: 'v8',
      // Every test tool writes under `test-reports/`: one folder to look in, and one to ignore.
      reportsDirectory: 'test-reports/coverage',
      // Every file of the code, loaded by a test or not, an app's plain helpers and its services (the studio's Node
      // side's) alone; types have no behaviour to cover.
      include: ['packages/*/src/**', 'apps/*/src/**/*.{utils,service}.ts'],
      exclude: ['**/*.types.ts', '**/*.constants.ts', '**/cli.*.ts'],
    },
  },
});
