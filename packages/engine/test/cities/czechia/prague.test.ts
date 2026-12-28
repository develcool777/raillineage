import { describe, expect, test } from 'vitest';
import { cityNetwork, closuresOn } from '../../support/cities.utils';

describe('Prague', () => {
  test.each([
    // The August 2002 flood: every line through the centre closed, each stretch back on its own day, B's centre last.
    [
      '2002-09-01',
      [
        'a Museum – Peace Square 2002-08-14 → 2002-10-26',
        'a Dejvická – Museum 2002-08-14 → 2002-12-21',
        'b Charles Square – Smíchov Station 2002-08-14 → 2002-12-16',
        'b Hloubětín – Palmovka 2002-08-14 → 2002-12-16',
        'b Palmovka – Charles Square 2002-08-14 → 2003-02-17',
        'c Main Station – Museum 2002-08-14 → 2002-10-12',
        'c Florenc – Main Station 2002-08-14 → 2002-10-19',
        'c Holešovice Station – Florenc 2002-08-13 → 2002-11-16',
      ],
    ],
    // The June 2013 flood: the centre closed ahead of the water, for days rather than months.
    [
      '2013-06-04',
      [
        'a Dejvická – Museum 2013-06-03 → 2013-06-06',
        'b Českomoravská – Smíchov Station 2013-06-03 → 2013-06-06',
        'c Museum – Main Station 2013-06-03 → 2013-06-05',
        'c Main Station – Kobylisy 2013-06-03 → 2013-06-07',
      ],
    ],
  ])('says what is closed for a while on %s, to the day it comes back', (date, closed) => {
    expect(closuresOn(cityNetwork('prague'), date)).toEqual(closed);
  });
});
