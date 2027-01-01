import { engineOf } from '@raillineage/engine/engine.utils';
import { NetworkFacts } from '@raillineage/engine/facts.service';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { asCity, planId } from '@raillineage/parser/testing/ids';
import { toTimestamp, YEAR_MS } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import { CHASE_FLIGHT_MAX_MS } from '../../src/playback/camera.constants';
import { CAMERA_PRE_SECONDS, FAST_YEARS_PER_SECOND, FREE_CAMERA_PRE_SECONDS, SLOW_YEARS_PER_SECOND } from '../../src/playback/player.constants';
import { StepAnimation } from '../../src/steps/animation.service';
import { MAX_FRAME_SECONDS } from '../../src/transitMap.constants';
import type { ViewMode } from '../../src/transitMap.types';
import { arrivalPlayhead, arrivalTimeOf, playbackSeconds, timeStateOf } from '../../src/transitMap.utils';

const today = toTimestamp('2026-01-01');
const asBuilt = () => NetworkFacts.create(asCity(tinyNetwork()), { today });
const planned = () => NetworkFacts.create(asCity(tinyNetwork()), { plan: planId('extension'), today });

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

  describe('playbackSeconds', () => {
    /**
     * How long a network's changes take at 1×, the camera free: each its beat, its drawing and its hold.
     *
     * @param facts - The network.
     * @param view - How it is seen.
     * @returns The seconds.
     */
    const changesSeconds = (facts: NetworkFacts, view: ViewMode) => {
      const { timeline } = engineOf(facts);
      let seconds = 0;
      for (const step of timeline.steps) {
        const animation = new StepAnimation(facts.changeOnMap(step.index), { geometry: facts, view });
        seconds += FREE_CAMERA_PRE_SECONDS + animation.drawSeconds + animation.holdSeconds;
      }
      return seconds;
    };

    test("with its camera free, lasts every change, its beat, drawing and hold, and the clock's run between their dates, fast through quiet years and slower into a change", () => {
      const facts = asBuilt();
      const years = (facts.playheads.end().time - facts.playheads.start().time) / YEAR_MS;
      const changes = changesSeconds(facts, '2d');
      // A tick that starts or ends a change, or the playback, counts whole.
      const ticks = (2 * engineOf(facts).timeline.steps.length + 1) * MAX_FRAME_SECONDS;
      const seconds = playbackSeconds(facts, { viewMode: '2d', camera: 'free' });
      expect(seconds).toBeGreaterThanOrEqual(changes + years / FAST_YEARS_PER_SECOND);
      expect(seconds).toBeLessThanOrEqual(changes + years / SLOW_YEARS_PER_SECOND + ticks);
    });

    test('lasts longer in 3D, where a stretch grows more slowly', () => {
      expect(playbackSeconds(asBuilt(), { viewMode: '3d', camera: 'free' }) - playbackSeconds(asBuilt(), { viewMode: '2d', camera: 'free' })).toBeCloseTo(
        changesSeconds(asBuilt(), '3d') - changesSeconds(asBuilt(), '2d'),
        0,
      );
    });

    /**
     * The network's changes as seen, each with whether a camera following it in 3D rides along it.
     *
     * @param view - How it is seen.
     * @returns Each change's animation.
     */
    const animationsOf = (view: ViewMode) => {
      const facts = asBuilt();
      const { timeline } = engineOf(facts);
      return timeline.steps.map(step => new StepAnimation(facts.changeOnMap(step.index), { geometry: facts, view }));
    };

    test("following, each change waits for the camera to get there: flat, a framing at least the camera's beat", () => {
      const facts = asBuilt();
      const framed = animationsOf('2d').filter(animation => animation.cameraPoints().length > 0).length;
      const waited = playbackSeconds(facts, { viewMode: '2d', camera: 'follow' }) - playbackSeconds(facts, { viewMode: '2d', camera: 'free' });
      expect(Math.abs(waited - framed * (CAMERA_PRE_SECONDS - FREE_CAMERA_PRE_SECONDS))).toBeLessThanOrEqual(framed * MAX_FRAME_SECONDS);
    });

    test('in 3D, a stretch ridden waits for the flight to where it starts, the longest from nowhere, and the others a framing', () => {
      const facts = asBuilt();
      const animations = animationsOf('3d');
      const ridden = animations.filter(animation => animation.ridden).length;
      const framed = animations.filter(animation => !animation.ridden && animation.cameraPoints().length > 0).length;
      const beat = CAMERA_PRE_SECONDS - FREE_CAMERA_PRE_SECONDS;
      const longest = CHASE_FLIGHT_MAX_MS / 1000 - FREE_CAMERA_PRE_SECONDS;
      const waited = playbackSeconds(facts, { viewMode: '3d', camera: 'follow' }) - playbackSeconds(facts, { viewMode: '3d', camera: 'free' });
      const ticks = animations.length * MAX_FRAME_SECONDS;
      expect(ridden).toBeGreaterThan(1);
      expect(waited).toBeGreaterThanOrEqual(longest + (ridden - 1 + framed) * beat - ticks);
      expect(waited).toBeLessThanOrEqual(ridden * longest + framed * beat + ticks);
    });
  });
});
