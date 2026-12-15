import { toTimestamp } from '@raillineage/core/date.utils';
import { NetworkFacts } from '@raillineage/network/facts.service';
import { planId } from '@raillineage/schema/testing/ids';
import { describe, expect, test } from 'vitest';
import { cityNetwork, lineSplits, playPlan, playWholeHistory } from '../../../support/history.utils';

describe('Budapest', () => {
  test('keeps each line in one piece, but where its history parts it', () => {
    expect(lineSplits(cityNetwork('budapest'))).toEqual([
      // M3's renovation closed its middle from November 2020, its ends running on their own.
      'm3 2020-11-07: 2 pieces',
    ]);
  });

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
    const facts = NetworkFacts.create(cityNetwork('budapest'), {});
    const closures = facts.asOf(facts.playheads.on(toTimestamp(date))).closures();
    expect(
      closures.map(
        ({ line, ends, since, until, wholeLine }) =>
          `${line.id} ${ends.map(end => end.name).join(' – ')} ${since} → ${until}${wholeLine ? ', whole line' : ''}`,
      ),
    ).toEqual(closed);
  });

  test('plays its whole history, every step, drawing frames without errors', () => {
    const played = playWholeHistory(cityNetwork('budapest'));
    expect(played.started).toBe(played.steps);
    expect(played.cursor).toBe(played.steps);
  });

  test.each([
    'm1-bkk-2014',
    'm2-hev-link',
    'm2-budagyongye',
    'm3-kaposztasmegyer',
    'network-1976',
    'revision-1980s',
    'm4-extensions',
    'm4-viragpiac-2009',
    'm5-first-phase',
    'm5-2005',
    'budapest-2070',
  ])('plays on through its %s plan, section by section', plan => {
    const played = playPlan(cityNetwork('budapest'), planId(plan));
    expect(played.steps).toBeGreaterThan(0);
    expect(played.started).toBe(played.steps);
    expect(played.cursor).toBe(played.steps);
  });
});
