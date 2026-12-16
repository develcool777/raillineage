import { byCodeUnits } from '@raillineage/core/text.utils';
import { playbackOf } from '@raillineage/renderer/testing/playback';
import { lineId, planId } from '@raillineage/schema/testing/ids';
import { describe, expect, test } from 'vitest';
import { cityNetwork, closuresOn, lineSplits, playPlan, playWholeHistory } from '../../../support/history.utils';

describe('Kyiv', () => {
  test('keeps each line in one piece, but where its history parts it', () => {
    expect(lineSplits(cityNetwork('kyiv'))).toEqual([
      // Its first line parted through the centre for half a year, while Teatralna was joined to it.
      'm1 1987-03-31: 2 pieces',
      // Its second line's south ran on its own from Demiivska, while the tunnel to Lybidska was rebuilt.
      'm2 2023-12-13: 2 pieces',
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
    // Water in the tunnel beyond Lybidska: the whole south shut, then a shuttle over all but the broken stretch.
    ['2023-12-10', ['m2 Demiivska – Teremky 2023-12-09 → 2023-12-13', 'm2 Lybidska – Demiivska 2023-12-09 → 2024-09-12']],
    ['2024-01-01', ['m2 Lybidska – Demiivska 2023-12-09 → 2024-09-12']],
    // Beams of the road bridge over Darnytsia taken down above the track, done a day early.
    ['2025-04-05', ['m1 Arsenalna – Lisova 2025-04-05 → 2025-04-06']],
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
