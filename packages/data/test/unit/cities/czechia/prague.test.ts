import { toTimestamp } from '@raillineage/core/date.utils';
import { NetworkFacts } from '@raillineage/network/facts.service';
import { planId } from '@raillineage/schema/testing/ids';
import { describe, expect, test } from 'vitest';
import { cityNetwork, lineSplits, playPlan, playWholeHistory } from '../../../support/history.utils';

describe('Prague', () => {
  test('keeps each line in one piece, but where its history parts it', () => {
    expect(lineSplits(cityNetwork('prague'))).toEqual([
      // After the 2002 flood B's ends came back first, Zličín's and Černý Most's, its middle under water.
      'b 2002-08-16: 2 pieces',
      // The 2013 flood closed B and C through the centre, their outer ends running on.
      'c 2013-06-03: 2 pieces',
      'b 2013-06-03: 2 pieces',
      // C's summer works close its middle for a week or more, its two ends running on their own.
      'c 2016-07-02: 2 pieces',
      'c 2017-07-01: 2 pieces',
      'c 2019-06-29: 2 pieces',
      'c 2020-07-04: 2 pieces',
      'c 2021-07-03: 2 pieces',
      'c 2023-07-01: 2 pieces',
      'c 2025-08-02: 2 pieces',
      'c 2026-07-04: 2 pieces',
    ]);
  });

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
    const facts = NetworkFacts.create(cityNetwork('prague'), {});
    const closures = facts.asOf(facts.playheads.on(toTimestamp(date))).closures();
    expect(
      closures.map(
        ({ line, ends, since, until, wholeLine }) =>
          `${line.id} ${ends.map(end => end.name).join(' – ')} ${since} → ${until}${wholeLine ? ', whole line' : ''}`,
      ),
    ).toEqual(closed);
  });

  test('plays its whole history, every step, drawing frames without errors', () => {
    const played = playWholeHistory(cityNetwork('prague'));
    expect(played.started).toBe(played.steps);
    expect(played.cursor).toBe(played.steps);
  });

  test.each([
    'line-d',
    'line-d-extensions',
    'line-a-airport',
    'line-a-hostivar',
    'line-c-cakovice',
    'line-b-west',
    'line-o-2022',
    'line-e',
    'line-c-uhrineves',
    'prague-2070',
    'study-1987',
  ])('plays on through its %s plan, section by section', plan => {
    const played = playPlan(cityNetwork('prague'), planId(plan));
    expect(played.steps).toBeGreaterThan(0);
    expect(played.started).toBe(played.steps);
    expect(played.cursor).toBe(played.steps);
  });
});
