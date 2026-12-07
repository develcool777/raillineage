import { toTimestamp, YEAR_MS } from '@raillineage/core/date.utils';
import { engineOf } from '@raillineage/network/engine.utils';
import { NetworkFacts } from '@raillineage/network/facts.service';
import { tinyNetwork } from '@raillineage/network/testing/tinyNetwork';
import { planId } from '@raillineage/schema/testing/ids';
import { describe, expect, test } from 'vitest';
import { FAST_YEARS_PER_SECOND, FREE_CAMERA_PRE_SECONDS, SLOW_YEARS_PER_SECOND } from '../../src/playback/player.constants';
import { StepAnimation } from '../../src/steps/animation.service';
import { MAX_FRAME_SECONDS } from '../../src/transitMap.constants';
import type { ViewMode } from '../../src/transitMap.types';
import { arrivalPlayhead, arrivalTimeOf, freePlaybackSeconds, timeStateOf } from '../../src/transitMap.utils';

const today = toTimestamp('2026-01-01');
const asBuilt = () => NetworkFacts.create(tinyNetwork(), { today });
const planned = () => NetworkFacts.create(tinyNetwork(), { plan: planId('extension'), today });

describe('TransitMapUtils', () => {
  describe('arrivalPlayhead', () => {
    test('rests without a moment: today, or a plan built', () => {
      expect(arrivalPlayhead(asBuilt().playheads, null)).toEqual(asBuilt().playheads.today());
      expect(arrivalPlayhead(planned().playheads, null)).toEqual(planned().playheads.end());
    });

    test('stands on the moment asked for, on the network given', () => {
      const day = toTimestamp('1905-01-01');
      expect(arrivalPlayhead(planned().playheads, { day })).toEqual(planned().playheads.on(day));
    });
  });

  describe('timeStateOf', () => {
    test('says of a playhead what the facts count there, and how the map stands', () => {
      const facts = asBuilt();
      const { playheads } = facts;
      const drawn = timeStateOf(facts, playheads.after(1, 0.5), { inPlan: false, playing: true });
      expect(drawn).toMatchObject({ ...playheads.after(1, 0.5), playing: true, atToday: false, atRest: false });
      expect(drawn.stats).toEqual(facts.asOf(playheads.after(1, 0.5)).stats());
      expect(timeStateOf(facts, playheads.today(), { inPlan: false, playing: false })).toMatchObject({ atToday: true, atRest: true });
    });
  });

  describe('arrivalTimeOf', () => {
    test('says of a network what its map will, paused where it arrives', () => {
      const facts = planned();
      expect(arrivalTimeOf(facts, null)).toMatchObject({ ...facts.playheads.end(), atRest: true, inPlan: true, playing: false });
      expect(arrivalTimeOf(facts, null).stats).toEqual(facts.asOf(facts.playheads.end()).stats());
    });
  });

  describe('freePlaybackSeconds', () => {
    /**
     * How long a network's changes take at 1×, the camera free: each its beat, its drawing and its hold.
     *
     * @param facts - The network.
     * @param view - How it is seen.
     * @returns The seconds.
     */
    const changesSeconds = (facts: NetworkFacts, view: ViewMode) => {
      const { index, timeline } = engineOf(facts);
      let seconds = 0;
      for (const step of timeline.steps) {
        const animation = new StepAnimation(step, { index, timeline, view });
        seconds += FREE_CAMERA_PRE_SECONDS + animation.drawSeconds + animation.holdSeconds;
      }
      return seconds;
    };

    test("lasts every change, its beat, drawing and hold, and the clock's run between their dates, fast through quiet years and slower into a change", () => {
      const facts = asBuilt();
      const years = (facts.playheads.end().time - facts.playheads.start().time) / YEAR_MS;
      const changes = changesSeconds(facts, '2d');
      // A tick that starts or ends a change, or the playback, counts whole.
      const ticks = (2 * engineOf(facts).timeline.steps.length + 1) * MAX_FRAME_SECONDS;
      const seconds = freePlaybackSeconds(facts, '2d');
      expect(seconds).toBeGreaterThanOrEqual(changes + years / FAST_YEARS_PER_SECOND);
      expect(seconds).toBeLessThanOrEqual(changes + years / SLOW_YEARS_PER_SECOND + ticks);
    });

    test('lasts longer in 3D, where a stretch grows more slowly', () => {
      expect(freePlaybackSeconds(asBuilt(), '3d') - freePlaybackSeconds(asBuilt(), '2d')).toBeCloseTo(
        changesSeconds(asBuilt(), '3d') - changesSeconds(asBuilt(), '2d'),
        0,
      );
    });
  });
});
