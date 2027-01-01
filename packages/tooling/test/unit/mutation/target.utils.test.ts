import { describe, expect, test } from 'vitest';
import { entryOf, optionsOf, sourceDirOf, targetOf, testDirOf } from '../../../src/mutation/target.utils';

describe('TargetUtils', () => {
  describe('optionsOf', () => {
    test('takes folders and flags in any order, six test runners unless told', () => {
      expect(optionsOf(['packages/parser', '--fresh', 'packages/map/src/steps', '--disable-bail', '--concurrency=8'])).toEqual({
        paths: ['packages/parser', 'packages/map/src/steps'],
        fresh: true,
        disableBail: true,
        concurrency: 8,
      });
      expect(optionsOf([])).toEqual({ paths: [], fresh: false, disableBail: false, concurrency: 6 });
    });

    test('refuses a flag it does not know, and a concurrency that is not a whole number of at least 1', () => {
      expect(() => optionsOf(['--fast'])).toThrow('No flag --fast: there are --fresh, --disable-bail and --concurrency=N.');
      expect(() => optionsOf(['--concurrency=0'])).toThrow('--concurrency=N takes a whole number of at least 1, not "0".');
      expect(() => optionsOf(['--concurrency=two'])).toThrow('not "two"');
      expect(() => optionsOf(['--concurrency=8x'])).toThrow('not "8x"');
      expect(() => optionsOf(['--concurrency=1x'])).toThrow('not "1x"');
      expect(() => optionsOf(['--concurrency=x1'])).toThrow('not "x1"');
    });
  });

  describe('sourceDirOf', () => {
    test("takes a package as its src/, and a folder in a package's or an app's src/ as it is", () => {
      expect(sourceDirOf('packages/parser')).toBe('packages/parser/src');
      expect(sourceDirOf('./packages/map/src/steps/')).toBe('packages/map/src/steps');
      expect(sourceDirOf('packages/parser/src')).toBe('packages/parser/src');
      expect(sourceDirOf('apps/site/src/utils')).toBe('apps/site/src/utils');
    });

    test('refuses a path outside the code', () => {
      expect(() => sourceDirOf('packages/parser/test/unit')).toThrow('No code in packages/parser/test/unit');
      expect(() => sourceDirOf('apps/site')).toThrow('No code in apps/site');
      expect(() => sourceDirOf('src/route')).toThrow('No code in src/route');
      expect(() => sourceDirOf('old/packages/parser')).toThrow('No code in old/packages/parser');
      expect(() => sourceDirOf('old/apps/site/src/utils')).toThrow('No code in old/apps/site/src/utils');
      expect(() => sourceDirOf('site/src/utils')).toThrow('No code in site/src/utils');
    });
  });

  describe('testDirOf', () => {
    test('mirrors src/ under test/unit/, the top of it too', () => {
      expect(testDirOf('packages/map/src/steps')).toBe('packages/map/test/unit/steps');
      expect(testDirOf('packages/parser/src')).toBe('packages/parser/test/unit');
      expect(testDirOf('apps/site/src/utils')).toBe('apps/site/test/unit/utils');
    });
  });

  describe('targetOf', () => {
    test("mutates each folder's code against its own tests, with a report and a cache of its own", () => {
      expect(targetOf(['packages/parser/src/plan', 'packages/parser/src/validation'], { fresh: true, disableBail: false, concurrency: 4 })).toEqual({
        mutate: ['packages/parser/src/plan/**/*.ts', 'packages/parser/src/validation/**/*.ts', '!**/*.types.ts', '!**/*.constants.ts', '!**/cli.*.ts'],
        testFiles: ['packages/parser/test/unit/plan/**/*.@(test|spec).ts', 'packages/parser/test/unit/validation/**/*.@(test|spec).ts'],
        incrementalFile: 'test-reports/stryker-incremental/packages-parser-src-plan+packages-parser-src-validation.json',
        force: true,
        disableBail: false,
        concurrency: 4,
        htmlReporter: { fileName: 'test-reports/mutation/packages-parser-src-plan+packages-parser-src-validation/index.html' },
        jsonReporter: { fileName: 'test-reports/mutation/packages-parser-src-plan+packages-parser-src-validation/mutation.json' },
      });
    });

    test("keeps every test's run apart from an ordinary one, and mutates only an app's plain helpers and its services", () => {
      const target = targetOf(['apps/site/src/utils', 'apps/studio/src/node/recorder'], { fresh: false, disableBail: true, concurrency: 6 });
      expect(target.incrementalFile).toBe('test-reports/stryker-incremental/apps-site-src-utils+apps-studio-src-node-recorder.all-tests.json');
      expect(target.mutate.slice(0, 2)).toEqual(['apps/site/src/utils/**/*.{utils,service}.ts', 'apps/studio/src/node/recorder/**/*.{utils,service}.ts']);
    });
  });

  describe('entryOf', () => {
    test('scores the share of the mutants that ran a test caught, a timeout as caught', () => {
      expect(entryOf(['Killed', 'Timeout', 'Killed', 'Survived', 'NoCoverage', 'Ignored', 'CompileError'], false, '2026-10-31')).toEqual({
        date: '2026-10-31',
        score: 60,
        killed: 3,
        survived: 1,
        noCoverage: 1,
        fresh: false,
      });
    });

    test('rounds to one decimal, and has no score when no mutant ran', () => {
      expect(entryOf(['Killed', 'Killed', 'Survived'], true, '2026-10-31').score).toBeCloseTo(66.7, 5);
      expect(entryOf(['Ignored'], true, '2026-10-31').score).toBeNull();
    });
  });
});
