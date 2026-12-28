import { playbackOf } from '@raillineage/renderer/testing/playback';
import { lineId, planId } from '@raillineage/schema/testing/ids';
import { byCodeUnits } from '@raillineage/utils/text.utils';
import { describe, expect, test } from 'vitest';
import { cityNetwork, closuresOn, lineSplits, playPlan, playWholeHistory } from '../../../support/history.utils';

describe('Kyiv', () => {
  test('keeps each line in one piece, but where its history parts it', () => {
    expect(lineSplits(cityNetwork('kyiv'))).toEqual([
      // Its first line parted through the centre for half a year, while Teatralna was joined to it.
      'm1 1987-03-31: 2 pieces',
      // Its third line ran on each side of the river on its own, no trains on the bridge, as the full-scale invasion
      // began; twice in March a curfew stopped the whole metro for a day, and it came back in two again.
      'm3 2022-02-28: 2 pieces',
      'm3 2022-03-17: 2 pieces',
      'm3 2022-03-23: 2 pieces',
      // Its second line's south ran on its own from Demiivska, while the tunnel to Lybidska was rebuilt.
      'm2 2023-12-13: 2 pieces',
      // Its third line parted at the South Bridge each time an attack damaged it; since 27 October no train has crossed.
      'm3 2026-10-02: 2 pieces',
      'm3 2026-10-22: 2 pieces',
      'm3 2026-10-27: 2 pieces',
    ]);
  });

  test.each([
    ['1987-06-01', ['m1 Khreshchatyk – Universytet 1987-03-31 → 1987-10-01']],
    // The city stopped the whole metro on the Maidan's last days, for one whole day.
    [
      '2014-02-19',
      [
        'm1 Akademmistechko – Lisova 2014-02-19 → 2014-02-20, whole line',
        'm2 Heroiv Dnipra – Teremky 2014-02-19 → 2014-02-20, whole line',
        'm3 Chervonyi Khutir – Syrets 2014-02-19 → 2014-02-20, whole line',
      ],
    ],
    // The pandemic: every metro in the country shut.
    [
      '2020-04-01',
      [
        'm1 Akademmistechko – Lisova 2020-03-18 → 2020-05-25, whole line',
        'm2 Heroiv Dnipra – Teremky 2020-03-18 → 2020-05-25, whole line',
        'm3 Chervonyi Khutir – Syrets 2020-03-18 → 2020-05-25, whole line',
      ],
    ],
    // The full-scale invasion: the first line's west stopped first, then all of it, then the whole metro for a curfew.
    ['2022-02-25', ['m1 Akademmistechko – Shuliavska 2022-02-25 → 2022-04-08']],
    [
      '2022-02-27',
      [
        'm1 Shuliavska – Universytet 2022-02-26 → 2022-02-28, whole line',
        'm1 Universytet – Teatralna 2022-02-26 → 2022-04-04, whole line',
        'm1 Akademmistechko – Shuliavska 2022-02-25 → 2022-04-08, whole line',
        'm1 Teatralna – Lisova 2022-02-26 → 2022-04-21, whole line',
        'm2 Heroiv Dnipra – Teremky 2022-02-27 → 2022-02-28, whole line',
        'm3 Vydubychi – Syrets 2022-02-27 → 2022-02-28, whole line',
        'm3 Chervonyi Khutir – Slavutych 2022-02-27 → 2022-02-28, whole line',
        'm3 Slavutych – Vydubychi 2022-02-27 → 2022-04-04, whole line',
      ],
    ],
    // Trains again, in pieces, running through the stations in the centre.
    [
      '2022-03-01',
      [
        'm1 Universytet – Teatralna 2022-02-26 → 2022-04-04',
        'm1 Akademmistechko – Shuliavska 2022-02-25 → 2022-04-08',
        'm1 Teatralna – Lisova 2022-02-26 → 2022-04-21',
        'm2 Ploshcha Lva Tolstoho 2022-02-28 → 2022-04-05',
        'm2 Maidan Nezalezhnosti 2022-02-28 → 2022-12-20',
        'm3 Slavutych – Vydubychi 2022-02-27 → 2022-04-04',
        'm3 Zoloti Vorota 2022-02-28 → 2022-04-04',
        'm3 Palats Sportu 2022-02-28 → 2022-04-05',
        'm3 Klovska 2022-02-28 → 2022-05-16',
      ],
    ],
    // Every line whole again, trains running through the stations still shut.
    [
      '2022-04-21',
      [
        'm1 Khreshchatyk 2022-04-21 → 2022-12-20',
        'm1 Hidropark 2022-04-21 → 2023-04-01',
        'm1 Dnipro 2022-04-21 → 2024-03-08',
        'm2 Maidan Nezalezhnosti 2022-02-28 → 2022-12-20',
        'm3 Klovska 2022-02-28 → 2022-05-16',
      ],
    ],
    // Water in the tunnel beyond Lybidska: the whole south shut, then a shuttle over all but the broken stretch.
    ['2023-12-10', ['m1 Dnipro 2022-04-21 → 2024-03-08', 'm2 Demiivska – Teremky 2023-12-09 → 2023-12-13', 'm2 Lybidska – Demiivska 2023-12-09 → 2024-09-12']],
    ['2024-01-01', ['m1 Dnipro 2022-04-21 → 2024-03-08', 'm2 Lybidska – Demiivska 2023-12-09 → 2024-09-12']],
    ['2024-03-08', ['m2 Lybidska – Demiivska 2023-12-09 → 2024-09-12']],
    // Attacks on the bridges' approaches: the first line's east for a day, then its station alone, trains running through.
    ['2026-10-19', ['m1 Darnytsia – Lisova 2026-10-19 → 2026-10-20']],
    ['2026-10-21', ['m1 Chernihivska 2026-10-20 → 2026-10-22']],
    // The South Bridge, and the stretch either side trains could not turn back on: shut twice for two days, then with
    // no day given for its return, Slavutych served from the left bank for ten days in December.
    ['2026-10-03', ['m3 Osokorky – Vydubychi 2026-10-02 → 2026-10-04']],
    ['2026-10-23', ['m3 Osokorky – Vydubychi 2026-10-22 → 2026-10-24']],
    ['2026-10-25', []],
    ['2026-11-15', ['m3 Osokorky – Slavutych 2026-10-27 → 2026-12-01', 'm3 Slavutych – Vydubychi 2026-10-27 → no date']],
    ['2026-12-05', ['m3 Slavutych – Vydubychi 2026-10-27 → no date']],
    ['2026-12-16', ['m3 Osokorky – Vydubychi 2026-10-27 → no date']],
  ])('says what is closed for a while on %s, to the day it comes back', (date, closed) => {
    expect(closuresOn(cityNetwork('kyiv'), date)).toEqual(closed);
  });

  test('plays its whole history, every step, drawing frames without errors', () => {
    const played = playWholeHistory(cityNetwork('kyiv'));
    expect(played.started).toBe(played.steps);
    expect(played.cursor).toBe(played.steps);
    // The second line's eighteen stations, back together in February 2014 and in May 2020: the eight renamed
    // on 2 February 1993 are each a change of their own, one at a time.
    expect(played.mostHighlighted).toBe(18);
  });

  test("runs its trains at about the metro's published average speed, 36.11 km/h", () => {
    const { facts } = playbackOf(cityNetwork('kyiv'));
    let km = 0;
    let seconds = 0;
    for (const { run, ride } of facts.asOf(facts.playheads.end()).trains().routes) {
      km += run.lengthKm;
      seconds += ride.seconds;
    }
    expect((km / seconds) * 3600).toBeGreaterThan(36.11 * 0.95);
    expect((km / seconds) * 3600).toBeLessThan(36.11 * 1.05);
  });

  test('runs a train the whole way to each end of a fork, in the 2070 concept', () => {
    const { facts } = playbackOf(cityNetwork('kyiv'), { plan: planId('kyiv-2070') });
    const runs = facts
      .asOf(facts.playheads.end())
      .trains()
      .routes.map(({ run }) => run)
      .filter(run => run.line === lineId('m3'));
    expect(runs.map(run => run.ends.toSorted(byCodeUnits).join('–')).toSorted(byCodeUnits)).toEqual([
      'poliarna–staroboryspilska',
      'selyshche-shevchenka–staroboryspilska',
    ]);
  });

  test.each(['under-construction', 'long-term', 'kyiv-2070'])('plays on through its %s plan, section by section', plan => {
    const played = playPlan(cityNetwork('kyiv'), planId(plan));
    expect(played.steps).toBeGreaterThan(0);
    expect(played.started).toBe(played.steps);
    expect(played.cursor).toBe(played.steps);
  });
});
