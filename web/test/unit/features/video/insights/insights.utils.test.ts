import { countOf } from '@raillineage/core/reels.utils';
import { NetworkFacts } from '@raillineage/engine/facts.service';
import { AROUND_TINY } from '@raillineage/engine/testing/boundaries';
import { planOnlyNetwork } from '@raillineage/engine/testing/planOnlyNetwork';
import { awayWithNoReturn, tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { asCity, planId } from '@raillineage/parser/testing/ids';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import { INSIGHTS_DRAW_MS, INSIGHTS_STAGGER_MS, INSIGHTS_START_MS } from '~/features/video/insights/insights.constants';
import {
  countUp,
  coverageTitleOf,
  insightsMotionOf,
  linesTitleOf,
  planFiguresOf,
  planGainOf,
  sharesOf,
  videoInsightsOf,
} from '~/features/video/insights/insights.utils';
import { FADE_MS, SCENE_MS } from '~/features/video/video.constants';
import { narrationOf, spokenSpanOf } from '~/features/video/voice/voice.utils';

const END_MS = SCENE_MS.end ?? 0;

describe('InsightsUtils', () => {
  describe('videoInsightsOf', () => {
    const facts = NetworkFacts.create(asCity(tinyNetwork()));

    test('asks the network for its size, history, lines and coverage', () => {
      const insights = videoInsightsOf(facts, AROUND_TINY);
      const growth = required(facts.growth() ?? undefined, 'its growth');
      expect(insights.stats).toEqual(facts.today().stats());
      expect(insights.stationYears).toEqual(growth.years.map(({ year, stations }) => ({ year, value: stations })));
      expect(insights.busiest).toEqual(growth.busiest);
      expect(insights.lines.length).toBeGreaterThan(0);
      // Named in the city's own language first, as the video names everything.
      expect(insights.lines.find(line => line.id === 'red')).toMatchObject({ name: 'Червона лінія', otherNames: ['Red line'] });
      expect(insights.coverage?.info.name).toBe(AROUND_TINY.name);
      expect(insights.coverage?.years.length).toBeGreaterThan(0);
    });

    test('measures no coverage without an outline', () => {
      expect(videoInsightsOf(facts, null).coverage).toBeNull();
    });

    test('has no history for a network never built', () => {
      const insights = videoInsightsOf(NetworkFacts.create(asCity(planOnlyNetwork())), AROUND_TINY);
      expect(insights).toMatchObject({ stationYears: [], decades: [], busiest: null });
      expect(insights.coverage?.years).toEqual([]);
    });
  });

  describe('coverageTitleOf', () => {
    test('says what coverage measures, where, and how far', () => {
      expect(coverageTitleOf(NetworkFacts.create(asCity(tinyNetwork())).coverage(AROUND_TINY).info(0, 800))).toBe(
        `${AROUND_TINY.name} within 800 m of a station`,
      );
    });
  });

  describe('linesTitleOf', () => {
    test('calls them the longest only where it leaves some out', () => {
      const { stats, lines } = videoInsightsOf(NetworkFacts.create(asCity(tinyNetwork())), null);
      expect(linesTitleOf({ lines, stats })).toBe('Lines');
      expect(linesTitleOf({ lines, stats: { ...stats, lines: lines.length + 1 } })).toBe('Longest lines');
    });
  });

  describe('planGainOf', () => {
    const today = NetworkFacts.create(asCity(tinyNetwork()));
    const planned = NetworkFacts.create(asCity(tinyNetwork()), { plan: planId('extension') });
    const before = today.asOf(today.playheads.rest()).stats();
    const after = planned.asOf(planned.playheads.rest()).stats();

    test('says what the plan changes, from its network as the plan is laid on it, the network as built, to its network built', () => {
      const gains = planGainOf(planned, AROUND_TINY);
      expect(gains.find(gain => gain.label === 'Stations')).toMatchObject({ from: before.stations, to: after.stations, before: String(before.stations) });
      expect(gains.find(gain => gain.label === 'Track')).toMatchObject({ from: Math.round(before.km), to: Math.round(after.km), unit: ' km' });
      expect(gains.at(-1)).toMatchObject({ label: coverageTitleOf(today.coverage(AROUND_TINY).info(0, 800)), unit: '%' });
    });

    test("counts from the network with what is closed with no return dated back, as the plan's card counts what it adds", () => {
      // Red away from B – D since 2020: back as the plan is laid on the network, it is not the plan's to add.
      const away = NetworkFacts.create(asCity(awayWithNoReturn()), { plan: planId('extension') });
      const laid = away.asOf(away.playheads.laid()).stats();
      expect(laid.km).toBeGreaterThan(away.today().stats().km);
      const track = planGainOf(away, null).find(gain => gain.label === 'Track');
      expect(track).toMatchObject({ from: Math.round(laid.km), to: Math.round(away.asOf(away.playheads.rest()).stats().km) });
      expect((track?.to ?? 0) - (track?.from ?? 0)).toBe(Math.round(required(away.plans()[0], 'its plan').facts.km));
    });

    test("measures what it reaches on the plan's network, as its map shades it: the share as the plan is laid on it, and what the plan gains on it", () => {
      const measure = planned.coverage(AROUND_TINY);
      const reached = measure.info(planned.playheads.laid().cursor, 800).share;
      expect(reached).toBe(today.coverage(AROUND_TINY).info(today.playheads.rest().cursor, 800).share);
      const coverage = planGainOf(planned, AROUND_TINY).at(-1);
      expect(coverage?.from).toBe(Math.round(reached * 100 * 10 ** (coverage?.decimals ?? 0)));
      expect(Number.isSafeInteger(coverage?.from)).toBe(true);
    });

    test('leaves out what it reaches without an outline, and whatever it leaves as it is', () => {
      expect(planGainOf(planned, null).map(gain => gain.unit)).not.toContain('%');
      expect(planGainOf(today, AROUND_TINY)).toEqual([]);
    });
  });

  describe('planFiguresOf', () => {
    const gains = planGainOf(NetworkFacts.create(asCity(tinyNetwork()), { plan: planId('extension') }), AROUND_TINY);
    const closing = narrationOf(['It adds a station.', 'It reaches more of the city.'], { 'It adds a station.': 4, 'It reaches more of the city.': 5 });
    const span = required(spokenSpanOf(closing) ?? undefined, 'the words said');
    const each = (span.toMs - span.fromMs) / gains.length;

    test('rolls each figure on from where the plan is laid, one after another as the closing is said, the last landing as its last word does', () => {
      expect(gains.length).toBeGreaterThan(1);
      const nows = (counted: number) => planFiguresOf(gains, counted, closing).map(({ count }) => count.now);
      expect(nows(span.fromMs)).toEqual(gains.map(gain => gain.from));
      // Halfway through the first one's share: it is on its way, the rest still where they were.
      const [first, ...rest] = nows(span.fromMs + each / 2);
      expect(first).toBeGreaterThan(gains[0]?.from ?? 0);
      expect(rest).toEqual(gains.slice(1).map(gain => gain.from));
      expect(nows(span.fromMs + each)[0]).toBe(gains[0]?.to);
      expect(nows(span.toMs - each / 2).at(-1)).toBeLessThan(gains.at(-1)?.to ?? 0);
      expect(nows(span.toMs)).toEqual(gains.map(gain => gain.to));
      expect(planFiguresOf(gains, Infinity, closing).map(({ gain }) => gain)).toEqual(gains);
    });

    test('rolls them all together as the card comes in, with nothing said', () => {
      const figures = planFiguresOf(gains, INSIGHTS_DRAW_MS / 2, narrationOf([], {}));
      for (const [place, { count }] of figures.entries())
        expect(count).toEqual(countOf(gains[place]?.from ?? 0, gains[place]?.to ?? 0, INSIGHTS_DRAW_MS / 2, INSIGHTS_DRAW_MS));
    });
  });

  describe('insightsMotionOf', () => {
    const last = INSIGHTS_START_MS + 3 * INSIGHTS_STAGGER_MS + FADE_MS / 2 + INSIGHTS_DRAW_MS;

    test('shows nothing at the very start of its scene', () => {
      expect(insightsMotionOf('insights', INSIGHTS_START_MS, null).growth).toMatchObject({ shown: 0, drawn: 0 });
    });

    test('brings the panels in one after another', () => {
      const { growth, lines } = insightsMotionOf('insights', INSIGHTS_START_MS + INSIGHTS_STAGGER_MS / 2, null);
      expect(growth.shown).toBeGreaterThan(0);
      expect(lines.shown).toBe(0);
    });

    test('counts its numbers along with its chart, resting on them through a scene after it', () => {
      expect(insightsMotionOf('insights', INSIGHTS_START_MS + FADE_MS / 2, null).growth.counted).toBe(0);
      expect(insightsMotionOf('end', 0, null).growth.counted).toBe(Infinity);
    });

    test('has each panel whole once its time is up, and on through an end card over them', () => {
      expect(insightsMotionOf('insights', last, null).coverage).toMatchObject({ shown: 1, drawn: 1 });
      expect(insightsMotionOf('end', 0, END_MS).coverage).toMatchObject({ shown: 1, drawn: 1 });
    });

    test('takes them out as their scene ends, if the next has none', () => {
      const scene = SCENE_MS.insights ?? 0;
      expect(insightsMotionOf('insights', scene - FADE_MS / 2, scene).growth.shown).toBe(0.5);
      expect(insightsMotionOf('insights', scene, scene).coverage.shown).toBe(0);
      expect(insightsMotionOf('insights', scene, null).coverage.shown).toBe(1);
      // An end card over them: they go as it ends, for the outro, which has none.
      expect(insightsMotionOf('end', END_MS - FADE_MS / 2, END_MS).lines.shown).toBe(0.5);
      expect(insightsMotionOf('end', END_MS, END_MS).lines.shown).toBe(0);
    });
  });

  describe('countUp', () => {
    test('counts a number from nothing, along with its chart', () => {
      expect(countUp(120, { shown: 1, drawn: 0, counted: 0 }).now).toBe(0);
      expect(countUp(120, { shown: 1, drawn: 1, counted: Infinity })).toEqual({ now: 120, before: 120 });
    });
  });

  describe('sharesOf', () => {
    test('gives each value as a share of the largest', () => {
      expect(sharesOf([5, 10, 0])).toEqual([0.5, 1, 0]);
    });

    test('gives nothing where nothing is above 0', () => {
      expect(sharesOf([0, 0])).toEqual([0, 0]);
    });
  });
});
