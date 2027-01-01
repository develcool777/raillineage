import { describe, expect, test } from 'vitest';
import { cityNetwork, closuresOn } from '../../support/cities.utils';

describe('Budapest', () => {
  test.each([
    // M1's renovation shut the whole line; M2's western half closed in 2006, its eastern in two phases in 2007.
    ['1995-06-01', ['m1 Mexikói Road – Vörösmarty Square 1995-03-05 → 1995-09-18, whole line']],
    ['2006-07-01', ['m2 Déli Railway Station – Astoria 2006-06-12 → 2006-08-20']],
    ['2007-07-01', ['m2 Keleti Railway Station – Örs vezér Square 2007-06-09 → 2007-08-20']],
    // M3's middle closed in stages from November 2020, each stretch back on its own day; ends in the order its diagram lists them.
    [
      '2021-06-01',
      [
        'm3 Nagyvárad Square – Kálvin Square 2020-11-07 → 2022-05-14',
        'm3 Kálvin Square – Deák Ferenc Square 2020-11-07 → 2023-01-23',
        'm3 Deák Ferenc Square – Lehel Square 2020-11-07 → 2023-03-20',
      ],
    ],
  ])('says what is closed for a while on %s, to the day it comes back', (date, closed) => {
    expect(closuresOn(cityNetwork('budapest'), date)).toEqual(closed);
  });
});
