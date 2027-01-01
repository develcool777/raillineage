import { RuleTester } from '@typescript-eslint/rule-tester';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, test } from 'vitest';
import { dataFiles, mirroredTests } from '../../../src/lint/fileRules.utils';

// The rule tester runs its cases as Vitest's tests.
RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = test;

/** The rule reads only where a file is, and what is beside it: no types. */
const tester = new RuleTester();

/** The repository, whose own files the cases are named for. */
const ROOT = fileURLToPath(new URL('../../../../../', import.meta.url));

tester.run('mirrored-tests', mirroredTests, {
  valid: [
    { name: 'a test named for its source file, suffix and all', code: '', filename: `${ROOT}packages/utils/test/unit/number.utils.test.ts` },
    { name: 'a source file with its test', code: '', filename: `${ROOT}packages/utils/src/number.utils.ts` },
    { name: 'a file in no package folder the rule knows', code: '', filename: `${ROOT}vitest.shared.ts` },
  ],
  invalid: [
    {
      name: 'a test named for its source without its suffix',
      code: '',
      filename: `${ROOT}packages/utils/test/unit/number.test.ts`,
      errors: [{ messageId: 'noSource', data: { source: 'src/number.ts or src/number.vue' } }],
    },
    {
      name: 'a source file without its test',
      code: '',
      filename: `${ROOT}packages/utils/src/missing.utils.ts`,
      errors: [{ messageId: 'noTest', data: { test: 'test/unit/missing.utils.test.ts or test/unit/missing.utils.spec.ts' } }],
    },
  ],
});

tester.run('data-files', dataFiles, {
  valid: [
    { name: 'an address the parser gives', code: "const address = servedAddressOf(city, 'boundary');" },
    { name: 'a JSON file of something else', code: "const scores = 'test-reports/mutation-scores.json';" },
    { name: 'the folder of the tests named for the cities', code: "const tests = new URL('test/unit/cities/', import.meta.url);" },
  ],
  invalid: [
    { name: "a city's outline, its path made", code: `const path = \`\${folder}/\${id}.boundary.json\`;`, errors: [{ messageId: 'named' }] },
    {
      name: "a city's picture, its name made from its network's",
      code: "const picture = network.replace(/\\.json$/, '.dark.webp');",
      errors: [{ messageId: 'named' }],
    },
    { name: 'the list of cities, imported', code: "import CITY_INDEX from '@raillineage/data/cities.json';", errors: [{ messageId: 'named' }] },
    { name: "the data's folder, from a command's", code: "const DATA = new URL('../../cities/', import.meta.url);", errors: [{ messageId: 'named' }] },
    { name: "the data's folder, from the root", code: "const SERVED = 'packages/data/cities/';", errors: [{ messageId: 'named' }] },
  ],
});
