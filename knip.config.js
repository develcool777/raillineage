/** What a package's tests and benchmarks are entered by. */
const TESTS = 'test/**/*.@(test|spec|bench).ts';

/** A package's own files: its source and its tests. */
const PROJECT = ['src/**/*.ts', 'test/**/*.ts'];

/**
 * What `pnpm code-quality:dead-code` reads: each workspace's entries, and the files nothing may leave unused.
 * @type {import('knip').KnipConfig}
 */
export default {
  workspaces: {
    '.': { entry: ['vitest.shared.ts'], project: ['vitest.*.ts', 'eslint/*.js'] },
    'packages/utils': { entry: [TESTS], project: PROJECT },
    'packages/parser': { entry: [TESTS], project: PROJECT },
    'packages/engine': { entry: [TESTS], project: PROJECT },
    'packages/map': { entry: [TESTS], project: PROJECT },
    'packages/core': {
      entry: [TESTS],
      project: ['src/**/*.{ts,vue,css}', 'test/**/*.ts'],
      // Not imported: Nuxt UI's Vite plugin finds the icons its tests bundle by their package.
      ignoreDependencies: ['@iconify-json/lucide'],
    },
    'apps/site': {
      entry: ['src/pages/**/*.vue', TESTS],
      project: ['src/**/*.{ts,vue,css}', 'test/**/*.ts'],
      // Neither is imported: Nuxt Icon finds the icons by their package, and `nuxt typecheck` runs vue-tsc.
      ignoreDependencies: ['@iconify-json/lucide', 'vue-tsc'],
    },
    'apps/studio': {
      // `vueFiles.types.ts` is a declaration TypeScript reads by the studio's tsconfig: nothing imports it. Its Node
      // side's commands are run by Node (`pnpm video:record`).
      entry: ['src/studio.entry.ts', 'src/vueFiles.types.ts', 'src/node/*/cli.ts', TESTS],
      project: ['src/**/*.{ts,vue,css}', 'test/**/*.ts'],
      // Not imported: Nuxt UI's Vite plugin finds the icons by their package.
      ignoreDependencies: ['@iconify-json/lucide'],
    },
    'packages/tooling': { entry: ['src/cli.*.ts', 'src/data/*/cli.ts', 'src/data/*/*.entry.ts', TESTS], project: PROJECT },
  },
};
