import { RuleTester } from '@typescript-eslint/rule-tester';
import { afterAll, describe, test } from 'vitest';
import { unnamedCities } from '../../../src/lint/cityRules.utils';

// The rule tester runs its cases as Vitest's tests.
RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = test;

/** The rule reads only what is written: no types. */
const tester = new RuleTester();

/** A made-up city's id and name, as the rule is told them: a city kept, by its id and its network's name. */
const CITY: [{ names: string[] }] = [{ names: ['north-town', 'North Town'] }];

tester.run('unnamed-cities', unnamedCities, {
  valid: [
    { name: 'code that names no city', code: "const line = lineId('red');", options: CITY },
    { name: "a city's name inside a word of its own", code: 'const northTowns = 2;', options: CITY },
    { name: 'no city in the list', code: "const city = 'north-town';", options: [{ names: [] }] },
  ],
  invalid: [
    {
      name: "a city's id, in a string",
      code: "const network = cityNetwork('north-town');",
      options: CITY,
      errors: [{ messageId: 'named', data: { name: 'north-town' }, line: 1, column: 30 }],
    },
    {
      name: "a city's name in a comment, in any case, each time it is written",
      code: '// NORTH TOWN, as north town says it\nconst line = 1;',
      options: CITY,
      errors: [
        { messageId: 'named', data: { name: 'NORTH TOWN' }, line: 1, column: 4 },
        { messageId: 'named', data: { name: 'north town' }, line: 1, column: 19 },
      ],
    },
  ],
});
