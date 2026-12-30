import { house, TOOL_CONFIGS } from './shared.js';

/** A test's helpers trust what they are given (`stationId('a')`, `asNetwork`), as a test may: source checks instead. */
const TEST_HELPERS = {
  group: ['@raillineage/*/testing/*'],
  message:
    "Source never takes a test's helpers, which trust what they are given: a string becomes an id by `isStationIn`/`isLineIn`/`isPlanIn` (`@raillineage/parser/ids.utils`), a city's file a city by `readCity` (`@raillineage/parser/stored.utils`).",
};

/**
 * What would let a stored file's shape keep or drop a key it does not know: the parser's shapes are strict,
 * so a misspelt key fails rather than vanishing.
 */
const LOOSE_SHAPES = [
  ...['object', 'looseObject'].map(property => ({ object: 'z', property })),
  ...['loose', 'passthrough', 'strip'].map(property => ({ property })),
].map(restricted => ({
  ...restricted,
  message: "A stored file's shape refuses a key it does not know, so a misspelt one fails rather than vanishing: `z.strictObject`.",
}));

/**
 * Ids and the files' doors: a string becomes an id only where it is checked (docs/CONVENTIONS.md), and keeps
 * its kind once it is one; a city's file is typed only at the parser's door, which checks it whole.
 */
export const idsConfig = [
  {
    files: ['**/*.{ts,vue}'],
    ignores: TOOL_CONFIGS,
    plugins: { house },
    rules: { 'house/checked-ids': 'error', 'house/branded-spread-key': 'error', 'house/branded-record-keys': 'error', 'house/served-files': 'error' },
  },
  // The doors: Zod reading a city's file, a segment's id made of its stations', and the ids a test names.
  {
    files: ['packages/parser/src/validation/shape.schema.ts', 'packages/parser/src/normalise/segmentIds.utils.ts', 'packages/parser/test/support/ids.utils.ts'],
    rules: { 'house/checked-ids': 'off' },
  },
  // A city's file typed at a door: Zod's, which checks it; the browser's, which trusts what CI checked; a test's own network.
  {
    files: ['packages/parser/src/validation/*.schema.ts', 'packages/parser/src/files/served.utils.ts', 'packages/parser/test/support/ids.utils.ts'],
    rules: { 'house/served-files': 'off' },
  },
  {
    files: ['packages/*/src/**/*.{ts,vue}', 'apps/*/src/**/*.{ts,vue}'],
    plugins: { house },
    rules: { 'house/test-helpers': ['error', { patterns: [TEST_HELPERS] }] },
  },
  // Every stored file's shape is strict, each tied to its type by its test.
  { files: ['packages/parser/src/**/*.ts'], rules: { 'no-restricted-properties': ['error', ...LOOSE_SHAPES] } },
];
