import { RuleTester } from '@typescript-eslint/rule-tester';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, test } from 'vitest';
import { factsGeometry } from '../../../src/lint/factsRules.utils';

// The rule tester runs its cases as Vitest's tests.
RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = test;

/**
 * Each case's code is a file of its own, outside every tsconfig, read with this package's options
 * (strict, as all the code is): the rule needs its types.
 */
const tester = new RuleTester({
  languageOptions: {
    parserOptions: {
      projectService: { allowDefaultProject: ['*.ts'], defaultProject: 'tsconfig.json' },
      tsconfigRootDir: fileURLToPath(new URL('../../..', import.meta.url)),
    },
  },
});

/** The engine's index and the facts, as far as the cases need them, and things to try them on. */
const ENGINE = `
type LngLat = [number, number];
type Bounds = [LngLat, LngLat];
declare class NetworkIndex {
  readonly segments: { coordinates: LngLat[] }[];
  readonly extent: Bounds | null;
  readonly centre: LngLat;
  coordOf(station: string): LngLat;
  extentOf(segments: number[]): Bounds | null;
  stationOf(station: string): { coordinate: LngLat };
  lineOf(line: string): { name: string };
}
declare const engine: { index: NetworkIndex };
declare const maybe: NetworkIndex | undefined;
declare const facts: { coordinateOf: (station: string) => LngLat; extent: Bounds | null; segments: number[] };
`;

describe('FactsRules', () => {
  describe('factsGeometry', () => {
    tester.run('facts-geometry', factsGeometry, {
      valid: [
        { name: "the facts' answers, by id", code: `${ENGINE}\nfacts.coordinateOf('a');\nconst framed = facts.extent;` },
        { name: 'what the index says of anything else', code: `${ENGINE}\nconst name = engine.index.lineOf('red').name;` },
        { name: 'a member of the same name on something else', code: `${ENGINE}\nconst { segments } = facts;\nconst count = facts.segments.length;` },
      ],
      invalid: [
        {
          name: 'where a station is',
          code: `${ENGINE}\nengine.index.coordOf('a');`,
          errors: [{ messageId: 'index', data: { name: 'coordOf', answer: '`facts.coordinateOf(station)`' } }],
        },
        { name: "a segment's track", code: `${ENGINE}\nconst track = engine.index.segments[0];`, errors: [{ messageId: 'index' }] },
        { name: 'the extent of an index that may be missing', code: `${ENGINE}\nconst framed = maybe?.extent;`, errors: [{ messageId: 'index' }] },
        {
          name: 'what frames it, destructured',
          code: `${ENGINE}\nconst { centre, extentOf } = engine.index;`,
          errors: [{ messageId: 'index' }, { messageId: 'index' }],
        },
        {
          name: 'a station, destructured from a parameter',
          code: `${ENGINE}\nconst where = ({ stationOf }: NetworkIndex) => stationOf('a').coordinate;`,
          errors: [{ messageId: 'index' }],
        },
      ],
    });
  });
});
