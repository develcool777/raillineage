import { RuleTester } from '@typescript-eslint/rule-tester';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, test } from 'vitest';
import { dataFiles, mirroredTests, packageDoors } from '../../../src/lint/fileRules.utils';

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
    { name: 'the folder of the tests named for the cities', code: "const tests = new URL('test/cities/', import.meta.url);" },
    { name: "the folder the studio's recordings go in", code: "const VIDEOS = new URL('../../../videos/', import.meta.url);" },
  ],
  invalid: [
    { name: "a city's outline, its path made", code: `const path = \`\${folder}/\${id}.boundary.json\`;`, errors: [{ messageId: 'named' }] },
    {
      name: "a city's picture, its name made from its network's",
      code: "const picture = network.replace(/\\.json$/, '.dark.webp');",
      errors: [{ messageId: 'named' }],
    },
    { name: 'the list of cities, imported', code: "import CITY_LIST from '../../../data/cities/cities.json';", errors: [{ messageId: 'named' }] },
    { name: "the data's folder, from a command's", code: "const DATA = new URL('../../cities/', import.meta.url);", errors: [{ messageId: 'named' }] },
    { name: "the data's folder, from the root", code: "const SERVED = 'data/cities/';", errors: [{ messageId: 'named' }] },
    { name: "the videos' folder, from the root", code: "const PROJECTS = 'data/videos/';", errors: [{ messageId: 'named' }] },
    { name: "a city's videos' pronunciations, their path made", code: `const path = \`\${city}/pronunciations.json\`;`, errors: [{ messageId: 'named' }] },
  ],
});

/** The packages, each by its folder from the repository's root, as the house's config tells the rule. */
const FOLDERS = { root: ROOT, packages: ['packages/utils', 'packages/parser', 'packages/engine', 'apps/site'] };

tester.run('package-doors', packageDoors, {
  valid: [
    {
      name: 'another package, by its exports',
      code: "import { required } from '@raillineage/utils/required.utils';",
      filename: `${ROOT}packages/engine/src/facts/facts.service.ts`,
      options: [FOLDERS],
    },
    {
      name: "a package's own file, by its path, from its tests",
      code: "import { NetworkFacts } from '../../../src/facts/facts.service';",
      filename: `${ROOT}packages/engine/test/unit/facts/facts.service.test.ts`,
      options: [FOLDERS],
    },
    {
      name: "the data, which is no package's, from the parser's door",
      code: "import CITY_LIST from '../../../../data/cities/cities.json';",
      filename: `${ROOT}packages/parser/src/files/served.utils.ts`,
      options: [FOLDERS],
    },
    {
      name: "the root's shared settings, from a package's config",
      code: "import { projectsOf } from '../../vitest.shared.ts';",
      filename: `${ROOT}packages/engine/vitest.config.ts`,
      options: [FOLDERS],
    },
    {
      name: "a folder named as a package's starts, which is not that package",
      code: "import { extra } from '../../../utils-extra/src/extra.utils.ts';",
      filename: `${ROOT}packages/engine/src/facts/facts.service.ts`,
      options: [FOLDERS],
    },
  ],
  invalid: [
    {
      name: "another package's source, by a path",
      code: "import { required } from '../../../utils/src/required.utils.ts';",
      filename: `${ROOT}packages/engine/src/facts/facts.service.ts`,
      options: [FOLDERS],
      errors: [{ messageId: 'byPath', data: { folder: 'packages/utils' } }],
    },
    {
      name: 'the app, from a package',
      code: "import type { ExplorerTab } from '../../../../apps/site/src/features/explorer/explorer.types';",
      filename: `${ROOT}packages/engine/src/facts/facts.service.ts`,
      options: [FOLDERS],
      errors: [{ messageId: 'byPath', data: { folder: 'apps/site' } }],
    },
    {
      name: "a package's test helpers, from the app's tests",
      code: "import { stationId } from '../../../../packages/parser/test/support/ids.utils';",
      filename: `${ROOT}apps/site/test/unit/explorer.utils.test.ts`,
      options: [FOLDERS],
      errors: [{ messageId: 'byPath', data: { folder: 'packages/parser' } }],
    },
    {
      name: 'passed on, by a path',
      code: "export { required } from '../../../utils/src/required.utils.ts';",
      filename: `${ROOT}packages/engine/src/facts/facts.service.ts`,
      options: [FOLDERS],
      errors: [{ messageId: 'byPath', data: { folder: 'packages/utils' } }],
    },
    {
      name: 'all of it passed on, by a path',
      code: "export * from '../../../utils/src/required.utils.ts';",
      filename: `${ROOT}packages/engine/src/facts/facts.service.ts`,
      options: [FOLDERS],
      errors: [{ messageId: 'byPath', data: { folder: 'packages/utils' } }],
    },
    {
      name: 'imported as it runs, by a path',
      code: "const facts = await import('../../../engine/src/facts/facts.service.ts');",
      filename: `${ROOT}packages/parser/src/files/served.utils.ts`,
      options: [FOLDERS],
      errors: [{ messageId: 'byPath', data: { folder: 'packages/engine' } }],
    },
  ],
});
