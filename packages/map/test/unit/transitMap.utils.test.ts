import { NetworkFacts } from '@raillineage/engine/facts.service';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { asCity } from '@raillineage/parser/testing/ids';
import { toTimestamp, YEAR_MS } from '@raillineage/utils/date.utils';
import { boundsOf } from '@raillineage/utils/geometry.utils';
import { describe, expect, test } from 'vitest';
import { CHASE_FLIGHT_MAX_MS, FREE_CAMERA_PRE_SECONDS } from '../../src/planning/camera.constants';
import { framingOf } from '../../src/planning/camera.utils';
import { CAMERA_PRE_SECONDS, FAST_YEARS_PER_SECOND, SLOW_YEARS_PER_SECOND } from '../../src/planning/schedule.constants';
import { stepTimingOf } from '../../src/planning/schedule.utils';
import type { PlaySeen, ViewMode } from '../../src/transitMap.types';
import { playSecondsOf } from '../../src/transitMap.utils';

const today = toTimestamp('2026-01-01');
const asBuilt = () => NetworkFacts.create(asCity(tinyNetwork()), { today });

describe('TransitMapUtils', () => {
  describe('playSecondsOf', () => {
    /** Room kept round what the camera frames. */
    const PADDING = { top: 60, right: 60, bottom: 60, left: 60 };

    /**
     * How the tiny network's play is seen: flat, its camera free, at 1920 × 1080, opening on the network whole.
     *
     * @param seen - What is seen otherwise.
     * @returns How it is seen.
     */
    const seenAs = (seen: Partial<PlaySeen> = {}): PlaySeen => ({
      viewMode: '2d',
      camera: 'free',
      drift: false,
      padding: PADDING,
      size: { width: 1920, height: 1080 },
      opening: { bounds: asBuilt().extent, padding: PADDING },
      ...seen,
    });

    /**
     * How long a network's changes take at 1×, the camera free: each its beat, its drawing and its hold.
     *
     * @param facts - The network.
     * @param view - How it is seen.
     * @returns The seconds.
     */
    const changesSeconds = (facts: NetworkFacts, view: ViewMode) => {
      let seconds = 0;
      for (const change of facts.changes()) {
        const timing = stepTimingOf(facts.changeOnMap(change.index), view);
        seconds += FREE_CAMERA_PRE_SECONDS + timing.drawSeconds + timing.holdSeconds;
      }
      return seconds;
    };

    test("with its camera free, lasts every change, its beat, drawing and hold, and the clock's run between their dates, fast through quiet years and slower into a change", () => {
      const facts = asBuilt();
      const years = (facts.playheads.end().time - facts.playheads.start().time) / YEAR_MS;
      const changes = changesSeconds(facts, '2d');
      const seconds = playSecondsOf(facts, seenAs());
      expect(seconds).toBeGreaterThanOrEqual(changes + years / FAST_YEARS_PER_SECOND);
      expect(seconds).toBeLessThan(changes + years / SLOW_YEARS_PER_SECOND);
    });

    test('lasts longer in 3D, where a stretch grows more slowly', () => {
      expect(playSecondsOf(asBuilt(), seenAs({ viewMode: '3d' })) - playSecondsOf(asBuilt(), seenAs())).toBeCloseTo(
        changesSeconds(asBuilt(), '3d') - changesSeconds(asBuilt(), '2d'),
        6,
      );
    });

    test("following, each change waits for the camera's move to it, a second where a free camera waits a beat; one it frames already, a beat", () => {
      const facts = asBuilt();
      const framed = facts.changes().filter(({ index }) => boundsOf(framingOf(facts.changeOnMap(index), facts).points) !== null).length;
      const moves = (playSecondsOf(facts, seenAs({ camera: 'follow' })) - playSecondsOf(facts, seenAs())) / (CAMERA_PRE_SECONDS - FREE_CAMERA_PRE_SECONDS);
      expect(moves).toBeCloseTo(Math.round(moves), 6);
      expect(Math.round(moves)).toBeGreaterThan(0);
      // Blue's spell away and its return frame the same stretch: the camera is there already for the return.
      expect(Math.round(moves)).toBeLessThan(framed);
    });

    test('in 3D, a stretch ridden waits for the flight down to where it starts, from wherever the play opens: the farther the longer, from the whole world without a box to open on', () => {
      const facts = asBuilt();
      const following = { viewMode: '3d', camera: 'follow' } as const;
      const near = playSecondsOf(facts, seenAs(following));
      const far = playSecondsOf(
        facts,
        seenAs({
          ...following,
          opening: {
            bounds: [
              [0.6, 51.5],
              [0.7, 51.6],
            ],
            padding: PADDING,
          },
        }),
      );
      // The first flight, from tens of km away, takes the longest a flight takes, where from the network it takes a framing's.
      expect(far - near).toBeCloseTo(CHASE_FLIGHT_MAX_MS / 1000 - CAMERA_PRE_SECONDS, 6);
      expect(playSecondsOf(facts, seenAs({ ...following, opening: { bounds: null, padding: PADDING } }))).toBeCloseTo(far, 6);
    });
  });
});
