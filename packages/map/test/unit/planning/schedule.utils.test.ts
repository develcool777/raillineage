import type { ChangeOnMap } from '@raillineage/engine/changeOnMap.types';
import { NetworkFacts } from '@raillineage/engine/facts.service';
import type { StepKind } from '@raillineage/engine/facts.types';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import type { Network } from '@raillineage/parser/network.types';
import { asCity, lineId, stationId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { clamp } from '@raillineage/utils/number.utils';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import { arrivalSeconds, growthSeconds } from '../../../src/planning/growth.utils';
import { BRIEF_SPELL_HOLD_SECONDS, CHANGE_PLAYS, FAST_YEARS_PER_SECOND, GROWTH_PACE, SLOW_YEARS_PER_SECOND } from '../../../src/planning/schedule.constants';
import { clockSeconds, clockYears, stepTimingOf } from '../../../src/planning/schedule.utils';
import { stretchIn, withBranch } from '../../support/stepFrames.utils';

describe('ScheduleUtils', () => {
  describe('clockSeconds', () => {
    test('runs the last 1.2 years at the slowest, a second, eases up from there to the fastest by 4 years out, and runs at it beyond', () => {
      expect(clockSeconds(0)).toBe(0);
      expect(clockSeconds(0.6)).toBe(0.5);
      expect(clockSeconds(1.2)).toBe(1);
      expect(clockSeconds(4)).toBeCloseTo(1 + Math.log(4 / 1.2), 12);
      // A year a quarter of a second.
      expect(clockSeconds(12) - clockSeconds(8)).toBeCloseTo(1, 12);
    });

    test('takes as long as a clock running as many years a second as are left, between the two speeds, frame by frame', () => {
      /**
       * The clock run into a date in frames of a ten-thousandth of a second, each at as many years a
       * second as are left, between the two speeds.
       *
       * @param years - The years left to the date.
       * @returns The seconds it takes.
       */
      const ticked = (years: number) => {
        const frame = 1e-4;
        let left = years;
        let frames = 0;
        while (left > 0) {
          left -= clamp(left, SLOW_YEARS_PER_SECOND, FAST_YEARS_PER_SECOND) * frame;
          frames++;
        }
        return frames * frame;
      };
      for (const years of [0.5, 1.2, 2.5, 4, 10, 37]) expect(clockSeconds(years)).toBeCloseTo(ticked(years), 3);
    });
  });

  describe('clockYears', () => {
    test("is the years the clock runs in its last seconds into a date, clockSeconds' other way", () => {
      for (const years of [0, 0.3, 1.2, 2, 4, 9.5, 120]) expect(clockYears(clockSeconds(years))).toBeCloseTo(years, 9);
      for (const seconds of [0, 0.5, 1, 1.7, 2.5, 30]) expect(clockSeconds(clockYears(seconds))).toBeCloseTo(seconds, 9);
    });

    test('runs on unbroken where the clock starts and ends easing, and runs no years before a date', () => {
      const eased = clockSeconds(FAST_YEARS_PER_SECOND);
      expect(clockYears(1)).toBe(SLOW_YEARS_PER_SECOND);
      expect(clockYears(1 + 1e-9)).toBeCloseTo(SLOW_YEARS_PER_SECOND, 6);
      expect(clockYears(eased - 1e-9)).toBeCloseTo(FAST_YEARS_PER_SECOND, 6);
      expect(clockYears(eased + 1e-9)).toBeCloseTo(FAST_YEARS_PER_SECOND, 6);
      expect(clockYears(-1)).toBe(0);
    });
  });

  describe('stepTimingOf', () => {
    /**
     * The first change of a kind, as the map plays it.
     *
     * @param kind - The kind.
     * @param where - Where to look.
     * @param where.after - A day before it: history's start, unless given.
     * @param where.network - The network: the tiny one, unless given.
     * @returns The change.
     */
    const firstOf = (kind: StepKind, { after = '1899-01-01', network = tinyNetwork() }: { after?: string; network?: Network } = {}): ChangeOnMap => {
      const facts = NetworkFacts.create(asCity(network), { today: toTimestamp('2026-01-01') });
      const change = facts.changes().find(candidate => candidate.kind === kind && (candidate.time ?? Infinity) > toTimestamp(after));
      return facts.changeOnMap(required(change, `a ${kind} after ${after}`).index);
    };

    test("rides a stretch opening as a train runs: its runs between stops at the view's pace, a stop at each station it opens, then held", () => {
      // Red's 1910 stretch from B: its one stop D, at its end, 2 km on; C opens on it later.
      const extension = firstOf('open', { after: '1905-01-01' });
      const { totalKm } = stretchIn(extension);
      const pace = GROWTH_PACE['2d'];
      expect(stepTimingOf(extension, '2d')).toEqual({
        ridden: true,
        retracts: false,
        drawSeconds: growthSeconds([totalKm], totalKm, pace),
        holdSeconds: CHANGE_PLAYS.open.holdSeconds,
        stops: [totalKm],
        arrivals: arrivalSeconds([totalKm], totalKm, pace),
        pace,
      });
    });

    test('grows a stretch more slowly in 3D, where the camera follows it at street level', () => {
      const extension = firstOf('open', { after: '1905-01-01' });
      const { totalKm } = stretchIn(extension);
      const close = stepTimingOf(extension, '3d');
      expect(close).toMatchObject({ drawSeconds: growthSeconds([totalKm], totalKm, GROWTH_PACE['3d']), pace: GROWTH_PACE['3d'] });
      expect(close.drawSeconds).toBeGreaterThan(stepTimingOf(extension, '2d').drawSeconds);
      expect(GROWTH_PACE['3d'].kmPerSecond).toBeLessThan(GROWTH_PACE['2d'].kmPerSecond);
      expect(GROWTH_PACE['3d'].stationSeconds).toBeGreaterThan(GROWTH_PACE['2d'].stationSeconds);
    });

    test('rides a stretch closing for good back from its far end, stopping only where a station leaves the map', () => {
      // Blue's B – C, closed in 1950: both stay on red.
      const closure = firstOf('close');
      const pace = GROWTH_PACE['2d'];
      expect(stepTimingOf(closure, '2d')).toEqual({
        ridden: true,
        retracts: true,
        drawSeconds: growthSeconds([], stretchIn(closure).totalKm, pace),
        holdSeconds: CHANGE_PLAYS.close.holdSeconds,
        stops: [],
        arrivals: [],
        pace,
      });
      // Blue's D – E alone in 1951: the front stops first at E, the far end, as it leaves the map, then runs back to D.
      const network = withBranch();
      network.segments.at(-1)!.lines[lineId('blue')]!.close = '1951-01-01';
      const branch = firstOf('close', { after: '1950-06-01', network });
      const { totalKm } = stretchIn(branch);
      expect(stepTimingOf(branch, '2d')).toMatchObject({
        stops: [0],
        drawSeconds: growthSeconds([0], totalKm, pace),
        arrivals: arrivalSeconds([0], totalKm, pace),
      });
    });

    test('sweeps a spell along its stretch at once, held for its caption alone when its return is the very next change', () => {
      // Blue's spell on B – C, 1940–1945: nothing between.
      expect(stepTimingOf(firstOf('suspend'), '2d')).toMatchObject({
        ridden: false,
        retracts: true,
        drawSeconds: CHANGE_PLAYS.suspend.drawSeconds,
        holdSeconds: BRIEF_SPELL_HOLD_SECONDS,
      });
      expect(stepTimingOf(firstOf('resume'), '2d')).toMatchObject({ ...CHANGE_PLAYS.resume, retracts: false });
      // B closed on both its lines 1915–1926: other changes come before it is back.
      const spell = [{ from: '1915-03-15', until: '1926-07-19' }];
      const network = tinyNetwork();
      network.stations[stationId('b')] = { ...network.stations[stationId('b')]!, suspended: { [lineId('red')]: spell, [lineId('pink')]: spell } };
      expect(stepTimingOf(firstOf('stationSuspend', { network }), '2d')).toMatchObject(CHANGE_PLAYS.stationSuspend);
      expect(stepTimingOf(firstOf('stationResume', { network }), '2d')).toMatchObject(CHANGE_PLAYS.stationResume);
      // B closed for a spring, its return the very next change.
      const spring = [{ from: '1915-03-15', until: '1915-06-01' }];
      const brief = tinyNetwork();
      brief.stations[stationId('b')] = { ...brief.stations[stationId('b')]!, suspended: { [lineId('red')]: spring, [lineId('pink')]: spring } };
      expect(stepTimingOf(firstOf('stationSuspend', { network: brief }), '2d')).toMatchObject({ holdSeconds: BRIEF_SPELL_HOLD_SECONDS });
    });

    test('plays any other change in place, as its kind says, at no pace of its own', () => {
      const inPlace = (['infill', 'rename', 'stationClose', 'identity'] as const).map(kind => stepTimingOf(firstOf(kind), '3d'));
      expect(inPlace).toEqual(
        (['infill', 'rename', 'stationClose', 'identity'] as const).map(kind => ({
          ...CHANGE_PLAYS[kind],
          retracts: false,
          stops: [],
          arrivals: [],
          pace: GROWTH_PACE['3d'],
        })),
      );
    });
  });
});
