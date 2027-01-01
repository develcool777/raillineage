import { NetworkFacts } from '@raillineage/engine/facts.service';
import { planOnlyNetwork } from '@raillineage/engine/testing/planOnlyNetwork';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import type { Network, PlanId } from '@raillineage/parser/network.types';
import { asCity, planId } from '@raillineage/parser/testing/ids';
import { describe, expect, test } from 'vitest';
import { videoEndingOn } from '@test/support/videos.utils';
import { WORDS_SIZES } from '~/features/video/thumbnail/thumbnail.constants';
import { fittingSizeOf, roomAround, wordsOf } from '~/features/video/thumbnail/thumbnail.utils';

/**
 * A network's facts, with a plan built on it if one is named.
 *
 * @param network - The network.
 * @param plan - The plan; none unless named.
 * @returns The facts.
 */
const factsOf = (network: Network, plan: PlanId | null = null): NetworkFacts => NetworkFacts.create(asCity(network), plan === null ? {} : { plan });

describe('ThumbnailUtils', () => {
  describe('wordsOf', () => {
    test("writes the network's name as the title, and the year in the plan's name, or the year it opened, none for one never built, with no hook, for a video that gives none, or none", () => {
      const named = planOnlyNetwork();
      // Its first plan named with a year, as a city's long-range plan often is.
      Object.assign(Object.values(named.plans ?? {})[0] ?? {}, { name: 'Test 2070' });
      const first = videoEndingOn(planId('first'));
      expect(wordsOf(factsOf(named, planId('first')), first)).toEqual({ title: 'METRO', year: '2070', hook: null });
      expect(wordsOf(factsOf(planOnlyNetwork(), planId('second')), first)).toEqual({ title: 'METRO', year: null, hook: null });
      // Its first line opened in 1900, the year after its history starts.
      expect(wordsOf(factsOf(tinyNetwork()), null)).toEqual({ title: 'METRO', year: '1900', hook: null });
      expect(wordsOf(factsOf(planOnlyNetwork()), null)).toEqual({ title: 'METRO', year: null, hook: null });
    });

    test("takes its video's project's words over its own", () => {
      const video = { ...videoEndingOn(planId('first')), thumbnail: { title: 'Test subway', year: '2099', hook: 'WHAT IF?' } };
      expect(wordsOf(factsOf(planOnlyNetwork(), planId('first')), video)).toEqual({ title: 'TEST SUBWAY', year: '2099', hook: 'WHAT IF?' });
    });
  });

  describe('fittingSizeOf', () => {
    test('writes a short line as large as asked, a long one smaller to fit, never below the smallest', () => {
      expect(fittingSizeOf('WHAT IF?', WORDS_SIZES.hook)).toBe(WORDS_SIZES.hook);
      expect(fittingSizeOf('COULD THIS HAPPEN?', WORDS_SIZES.hook)).toBeLessThan(WORDS_SIZES.hook);
      expect(fittingSizeOf('A HOOK FAR TOO LONG FOR ANY THUMBNAIL AT ALL', WORDS_SIZES.hook)).toBe(WORDS_SIZES.smallest);
    });
  });

  describe('roomAround', () => {
    test('keeps clear all of the picture outside the part given, each side as far as the part is from it', () => {
      expect(roomAround({ left: 0.5, right: 0.75, top: 0.25, bottom: 0.5 }, { width: 1280, height: 720 })).toEqual({
        top: 180,
        bottom: 360,
        left: 640,
        right: 320,
      });
    });
  });
});
