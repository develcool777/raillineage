import checkFile from 'eslint-plugin-check-file';
import { readCity, storedCities } from '../packages/parser/src/files/stored.utils.ts';
import { CLI_FILES, house, TEST_FILES, TOOL_CONFIGS } from './shared.js';

/**
 * Every city's id and its name, as its network gives it, read by the parser: what the packages beneath the data never
 * write. Every city kept, listed or not: one is kept while it is researched, before it is listed.
 */
const CITY_NAMES = storedCities().flatMap(city => [city.id, readCity(city).meta.city]);
if (CITY_NAMES.length === 0) throw new Error('No city kept: the cities the packages beneath the data never name are read from their networks.');

/**
 * What a source file may be called: `<camelName>.<role>.ts`, or `<camelName>.<role>.types.ts` for the
 * types of one file. A `.entry.ts` is where an app's pages start, which Vite serves (the studio's `studio.entry.ts`).
 */
const SOURCE_FILE = '+([a-z])*([a-zA-Z0-9])?(.@(service|utils|composable|store)).@(service|utils|constants|types|schema|composable|store|entry)';
/**
 * What a test file may be called: the source file it tests, `<camelName>.<role>`, then `.test.ts`, run
 * in node, or `.spec.ts`, in happy-dom (`vitest.shared.ts`); a benchmark's `<camelName>.bench.ts`,
 * timed (`pnpm test-bench`); the site's in a browser, `<camelName>.e2e.ts` (`apps/site/playwright.config.ts`),
 * named for the surface it opens; or a support file's `.utils.ts`/`.types.ts`/`.constants.ts`.
 */
const TEST_FILE = '+([a-z])*([a-zA-Z0-9])?(.@(service|utils|constants|schema|composable|store|entry)).@(test|spec|bench|e2e|utils|types|constants)';
/** A component's spec: the component's own name, `LinesSection.spec.ts` for `LinesSection.vue`, rendered in happy-dom. */
const COMPONENT_SPEC = '+([A-Z])*([a-zA-Z0-9]).spec';
/** A command's file name. */
const SCRIPT_FILE = 'cli?(.+([a-zA-Z0-9]))';
/** What files and folders are called, and where each kind lives. */
export const filesConfig = [
  // No file passes 500 lines: a subject that big splits by job. Every line counts, comments too, as the
  // convention says: a file's doc comments are what a reader has to get through. A test is exempt: it
  // lists cases, one after another, and a long list of them reads no harder than a short one.
  {
    files: ['packages/*/src/**/*.{ts,vue}', 'apps/*/src/**/*.{ts,vue}'],
    rules: { 'max-lines': ['error', { max: 500, skipBlankLines: false, skipComments: false }] },
  },
  {
    files: ['packages/*/src/**/*.ts', 'apps/*/src/**/*.ts'],
    ignores: [...TOOL_CONFIGS, ...CLI_FILES],
    plugins: { 'check-file': checkFile },
    rules: {
      'check-file/filename-naming-convention': ['error', { '**/*.ts': SOURCE_FILE }],
      'check-file/folder-naming-convention': ['error', { '**/': 'CAMEL_CASE' }],
      // No barrels, no `types/` folders: a file's types sit beside it, as `<name>.types.ts`.
      'check-file/filename-blocklist': ['error', { '**/index.ts': '*.utils.ts', '**/types/**/*.ts': '*.types.ts' }],
    },
  },
  {
    files: TEST_FILES,
    plugins: { 'check-file': checkFile },
    rules: {
      'check-file/filename-naming-convention': ['error', { '**/*.ts': TEST_FILE }],
      'check-file/folder-naming-convention': ['error', { '**/': 'CAMEL_CASE' }],
      // A test is in `test/unit/` (beside the code it mirrors), a benchmark in `test/bench/`, the site's
      // in a browser in `test/e2e/`, and what they share in `test/support/`; the engine's city tests in
      // `test/cities/` (below).
      'check-file/folder-match-with-fex': [
        'error',
        {
          '*.test.ts': '**/test/unit/**',
          '*.spec.ts': '**/test/unit/**',
          '*.bench.ts': '**/test/bench/**',
          '*.e2e.ts': '**/test/e2e/**',
          '*.utils.ts': '**/test/support/**',
        },
      ],
    },
  },
  // The engine's city tests, beside the tests that mirror its code: each city's own facts and benchmark, named
  // for the city they check (the engine's Vitest config finds each one's city), and what every city holds.
  {
    files: ['packages/engine/test/cities/**/*.ts'],
    plugins: { 'check-file': checkFile },
    rules: { 'check-file/folder-match-with-fex': ['error', { '*.test.ts': '**/test/cities/**', '*.bench.ts': '**/test/cities/**' }] },
  },
  // A component's spec takes the component's name, in place of a test's (the later block wins).
  {
    files: ['packages/core/test/unit/**/components/*.spec.ts', 'apps/*/test/unit/**/components/*.spec.ts'],
    plugins: { 'check-file': checkFile },
    rules: { 'check-file/filename-naming-convention': ['error', { '**/*.ts': COMPONENT_SPEC }] },
  },
  // A test and the file it tests are named for each other, suffix and all, as in dataroom-ui
  // (`house/mirrored-tests`): every test names a source file that is there, and each service, utils
  // and store, where the logic is, has its test. A rename or a delete that leaves either behind fails.
  {
    files: [
      'packages/*/src/**/*.{service,utils,store}.ts',
      'apps/*/src/**/*.{service,utils,store}.ts',
      'packages/*/test/unit/**/*.ts',
      'apps/*/test/unit/**/*.ts',
    ],
    ignores: CLI_FILES,
    plugins: { house },
    rules: { 'house/mirrored-tests': 'error' },
  },
  {
    files: CLI_FILES,
    plugins: { 'check-file': checkFile },
    rules: { 'check-file/filename-naming-convention': ['error', { '**/*.ts': SCRIPT_FILE }] },
  },
  {
    files: ['packages/core/src/**/components/**/*.vue', 'apps/*/src/**/components/**/*.vue'],
    plugins: { 'check-file': checkFile },
    rules: { 'check-file/filename-naming-convention': ['error', { '**/*.vue': 'PASCAL_CASE' }] },
  },
  // A city's files are named by the parser alone (`house/data-files`), which knows where each is kept
  // and reads and writes it: everywhere else, tools' configs and tests too, asks it. The rule's own test
  // names what the rule catches.
  {
    files: ['**/*.{ts,vue}'],
    ignores: ['packages/parser/**', 'packages/tooling/test/unit/lint/fileRules.utils.test.ts'],
    plugins: { house },
    rules: { 'house/data-files': 'error' },
  },
  // The packages beneath the data know no city (`house/unnamed-cities`): they draw, play, word and answer for
  // any network, in their code, comments and tests. The engine's city tests are the one place a city is named:
  // each city's own facts, read from inside the engine.
  {
    files: ['packages/{utils,parser,engine,map,core}/**/*.{ts,vue}'],
    ignores: ['packages/engine/test/cities/**'],
    plugins: { house },
    rules: { 'house/unnamed-cities': ['error', { names: CITY_NAMES }] },
  },
  // What the app writes of a measure is `core`'s (`house/measures-by-core`): a length, an area, a walk or a time,
  // written once the same everywhere, never a value with its unit after it where it is shown.
  {
    files: ['apps/*/{src,server,modules}/**/*.{ts,vue}'],
    plugins: { house },
    rules: { 'house/measures-by-core': 'error' },
  },
  // What a video shows is laid out in its frame, its own size, wherever it is shown (`house/frame-units`): the
  // studio's frame and what lies over it, and core's components, which both apps show in theirs. The setup
  // page's own parts, round the frame, are laid out in the window.
  {
    files: ['apps/studio/src/features/video/**/*.{ts,vue}', 'packages/core/src/**/*.{ts,vue}'],
    ignores: ['apps/studio/src/features/video/record/**', 'apps/studio/src/features/video/timeline/**'],
    plugins: { house },
    rules: { 'house/frame-units': 'error' },
  },
  // Tool configs export what their tool expects.
  {
    files: TOOL_CONFIGS,
    rules: { '@typescript-eslint/naming-convention': 'off', 'id-length': 'off' },
  },
];
