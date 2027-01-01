import { COVERAGE_DEFAULT_METRES } from '@raillineage/engine/coverage.constants';
import { NetworkFacts } from '@raillineage/engine/facts.service';
import type { PlanInfo } from '@raillineage/engine/facts.types';
import { AROUND_TINY } from '@raillineage/engine/testing/boundaries';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { playSecondsOf } from '@raillineage/map/transitMap.utils';
import type { PlanStatus } from '@raillineage/parser/network.types';
import { asCity, lineId, planId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import { INSIGHTS_COLUMN_VW } from '~/features/video/insights/insights.constants';
import {
  END_HOLD_MS,
  FADE_MS,
  FINALE_RISE_MS,
  WHOLE_FIT_MS,
  PLAN_END_VW,
  PLAN_INTRO_MS,
  SCENE_MS,
  SHORT_HISTORY_SECONDS,
  VIDEO_MAP_TEXT,
  VIDEO_PLAN_PACE,
  VIDEO_SPEED,
} from '~/features/video/video.constants';
import {
  historySpan,
  historySpeedOf,
  pageStateOf,
  playSeenOf,
  sceneClockOf,
  sceneEnded,
  sceneMsOf,
  shownFor,
  spokenAddress,
  videoAddressOf,
  videoAskedOf,
  videoCutOf,
  videoLayersOf,
  videoMapPropsOf,
  videoPaddingOf,
  videoPlanOf,
  videoQueryOf,
  videoScriptOf,
  wholeFitMsOf,
  videoSetupAddressOf,
} from '~/features/video/video.utils';
import { narrationOf, spokenSpanOf } from '~/features/video/voice/voice.utils';

/**
 * A plan of a status, as the network gives it.
 *
 * @param id - Its id.
 * @param status - How far it has got.
 * @returns The plan.
 */
const planOf = (id: string, status: PlanStatus): PlanInfo => ({
  id: planId(id),
  name: id,
  otherNames: [],
  status,
  narration: [],
  closing: [],
  facts: { stations: 0, km: 0, lines: [] },
});

/** How long each scene that moves on by itself shows, ms. */
const { title: TITLE_MS = 0, insights: INSIGHTS_MS = 0, overview: OVERVIEW_MS = 0, end: END_MS = 0 } = SCENE_MS;

describe('VideoUtils', () => {
  describe('videoScriptOf', () => {
    const plan = planOf('later', 'concept');

    test('ends on today, and opens on it close in, then whole: the title, the history, the whole network, its numbers, the end card over them, the outro', () => {
      const script = videoScriptOf(null, 'full');
      expect(script.map(beat => beat.scene)).toEqual(['ready', 'title', 'history', 'overview', 'insights', 'end', 'outro', 'done']);
      expect(script.map(beat => beat.framing)).toEqual(['closeUp', 'opening', 'playing', 'whole', 'insights', 'insights', 'whole', 'whole']);
      expect(script.map(beat => beat.plan)).toEqual(script.map(() => null));
    });

    test('goes on past its numbers with a plan, and ends on it built, in its finale to the outro; it opens on it built too', () => {
      const script = videoScriptOf(plan, 'full');
      expect(script.slice(4).map(beat => beat.scene)).toEqual(['insights', 'plan', 'overview', 'end', 'outro', 'done']);
      expect(script.map(beat => beat.plan)).toEqual([plan, plan, null, null, null, plan, plan, plan, plan, plan]);
      expect(script.map(beat => beat.framing)).toEqual([
        'closeUp',
        'opening',
        'playing',
        'whole',
        'insights',
        'playing',
        'finale',
        'finale',
        'finale',
        'finale',
      ]);
      // The plan plays faster than the history; every other beat at the speed asked.
      expect(script.map(beat => beat.pace)).toEqual([1, 1, 1, 1, 1, VIDEO_PLAN_PACE, 1, 1, 1, 1]);
    });

    test('opens a Short close in too, then holds the whole network in its tall frame through the history and the end card: no numbers, no plan', () => {
      const script = videoScriptOf(plan, 'short');
      expect(script.map(beat => beat.scene)).toEqual(['ready', 'title', 'history', 'end', 'done']);
      expect(script.map(beat => beat.framing)).toEqual(['closeUp', 'timelapse', 'timelapse', 'timelapse', 'timelapse']);
      expect(script.map(beat => beat.plan)).toEqual(script.map(() => null));
      expect(script.map(beat => beat.pace)).toEqual(script.map(() => 1));
    });
  });

  describe('wholeFitMsOf', () => {
    const plan = planOf('later', 'concept');

    test("rises slowly to the whole network as a plan's finale starts, and frames it no more till the end, the camera turning round it", () => {
      const script = videoScriptOf(plan, 'full');
      const fits = script.map((_, place) => wholeFitMsOf(script, place));
      expect(script.map(beat => beat.scene)).toEqual(['ready', 'title', 'history', 'overview', 'insights', 'plan', 'overview', 'end', 'outro', 'done']);
      expect(fits).toEqual([null, null, null, WHOLE_FIT_MS, WHOLE_FIT_MS, null, FINALE_RISE_MS, null, null, null]);
    });

    test('draws back to the whole network after a history alone, framing it again only where the framing changes', () => {
      const script = videoScriptOf(null, 'full');
      const fits = script.map((_, place) => wholeFitMsOf(script, place));
      expect(script.map(beat => beat.scene)).toEqual(['ready', 'title', 'history', 'overview', 'insights', 'end', 'outro', 'done']);
      expect(fits).toEqual([null, null, null, WHOLE_FIT_MS, WHOLE_FIT_MS, null, WHOLE_FIT_MS, null]);
    });
  });

  describe('videoCutOf', () => {
    test('makes a tall frame a Short, any other the whole video', () => {
      expect(videoCutOf({ width: 1080, height: 1920 })).toBe('short');
      expect(videoCutOf({ width: 1920, height: 1080 })).toBe('full');
      expect(videoCutOf({ width: 1080, height: 1080 })).toBe('full');
    });
  });

  describe('historySpeedOf', () => {
    const facts = NetworkFacts.create(asCity(tinyNetwork()));
    const tall = { width: 1080, height: 1920 };

    test('plays the whole video at the speed asked', () => {
      expect(historySpeedOf(videoScriptOf(null, 'full'), { speed: 2, viewMode: '3d', size: { width: 1920, height: 1080 } }, facts)).toBe(2);
    });

    test("plays a Short's history in its length, flat and its camera free whatever the view asked, never slower than a video's own", () => {
      const short = videoScriptOf(null, 'short');
      // A free camera never moves: its play lasts as long from wherever it opens, whatever room it keeps.
      const room = { top: 0, right: 0, bottom: 0, left: 0 };
      const seconds = playSecondsOf(facts, {
        viewMode: '2d',
        camera: 'free',
        drift: false,
        padding: room,
        size: tall,
        opening: { bounds: null, padding: room },
      });
      expect(historySpeedOf(short, { speed: 2, viewMode: '3d', size: tall }, facts)).toBe(Math.max(VIDEO_SPEED, seconds / SHORT_HISTORY_SECONDS));
      expect(
        historySpeedOf(
          short,
          { speed: 2, viewMode: '3d', size: tall },
          NetworkFacts.create(asCity(tinyNetwork()), { hidden: [lineId('red'), lineId('pink'), lineId('green')] }),
        ),
      ).toBe(VIDEO_SPEED);
    });
  });

  describe('playSeenOf', () => {
    const size = { width: 1920, height: 1080 };
    const built = NetworkFacts.create(asCity(tinyNetwork()));
    const planned = NetworkFacts.create(asCity(tinyNetwork()), { plan: planId('extension') });
    const networks = { built, planned };
    const script = videoScriptOf(required(built.plans()[0], 'a plan'), 'full');
    const placeOf = (scene: string) => script.findIndex(beat => beat.scene === scene);

    test("sees a beat's play as the beat frames it, from where the beat before left the camera: framing the network it showed, in its room", () => {
      // The plan plays on from the panels, which show the network as built.
      expect(playSeenOf(script, placeOf('plan'), networks, { viewMode: '3d', size })).toEqual({
        viewMode: '3d',
        camera: 'follow',
        drift: true,
        padding: videoPaddingOf(size, 'playing'),
        size,
        opening: { bounds: built.extent, padding: videoPaddingOf(size, 'insights') },
      });
      // The history plays on from the title, which shows the network as the video leaves it, its plan laid.
      expect(playSeenOf(script, placeOf('history'), networks, { viewMode: '2d', size })).toMatchObject({
        viewMode: '2d',
        opening: { bounds: planned.extent, padding: videoPaddingOf(size, 'opening') },
      });
    });

    test('sees nothing before the first beat, outside the script, or on a network not made', () => {
      expect(playSeenOf(script, 0, networks, { viewMode: '3d', size })).toBeNull();
      expect(playSeenOf(script, script.length, networks, { viewMode: '3d', size })).toBeNull();
      expect(playSeenOf(script, placeOf('history'), { built, planned: null }, { viewMode: '3d', size })).toBeNull();
    });
  });

  describe('sceneEnded', () => {
    const silent = narrationOf([], {});

    test('ends the title, the numbers, the overview and the end card as their time runs out', () => {
      expect(sceneEnded('title', TITLE_MS - 1, silent)).toBe(false);
      expect(sceneEnded('title', TITLE_MS, silent)).toBe(true);
      expect(sceneEnded('insights', INSIGHTS_MS, silent)).toBe(true);
      expect(sceneEnded('overview', OVERVIEW_MS, silent)).toBe(true);
      expect(sceneEnded('end', END_MS, silent)).toBe(true);
    });

    test("keeps a plan's end card until its closing's last word and a hold after it, and never shorter than its own", () => {
      const closing = narrationOf(['It adds a station.', 'It reaches more of the city.'], { 'It adds a station.': 8, 'It reaches more of the city.': 9 });
      const heldMs = (spokenSpanOf(closing)?.toMs ?? 0) + END_HOLD_MS;
      expect(heldMs).toBeGreaterThan(END_MS);
      expect(sceneMsOf('end', closing)).toBe(heldMs);
      expect(sceneEnded('end', END_MS, closing)).toBe(false);
      expect(sceneEnded('end', heldMs - 1, closing)).toBe(false);
      expect(sceneEnded('end', heldMs, closing)).toBe(true);
      expect(sceneMsOf('end', narrationOf(['It adds a station.'], { 'It adds a station.': 1 }))).toBe(END_MS);
      // Only the end card is said over: the rest keep their own.
      expect(sceneMsOf('outro', closing)).toBe(SCENE_MS.outro);
    });

    test('leaves the history and a plan to their playback, and a video not started, or over, as it is', () => {
      for (const scene of ['history', 'plan', 'ready', 'done'] as const) expect(sceneEnded(scene, 10 * 60_000, silent)).toBe(false);
    });
  });

  describe('sceneClockOf', () => {
    test("stands ready at the network's end, plays the history and a plan from their start, and leaves the clock where it is for the rest", () => {
      const built = NetworkFacts.create(asCity(tinyNetwork()));
      const planned = NetworkFacts.create(asCity(tinyNetwork()), { plan: planId('extension') });
      expect(sceneClockOf('ready', planned)).toMatchObject({ at: planned.playheads.end(), playing: false, step: null });
      expect(sceneClockOf('history', built)).toMatchObject({ at: built.playheads.start(), playing: true });
      expect(sceneClockOf('plan', planned)).toMatchObject({ at: planned.playheads.start(), playing: true });
      const rest = ['loading', 'title', 'overview', 'insights', 'end', 'outro', 'done'] as const;
      expect(rest.map(scene => sceneClockOf(scene, built))).toEqual(rest.map(() => null));
    });
  });

  describe('videoPlanOf', () => {
    const plans = [planOf('now', 'under-construction'), planOf('idea', 'concept')];

    test('plays the plan its address names, whatever its status', () => {
      expect(videoPlanOf(plans, false, 'idea')?.name).toBe('idea');
    });

    test('plays none unless asked, nor one the network does not have', () => {
      expect(videoPlanOf(plans, false, null)).toBeNull();
      expect(videoPlanOf(plans, false, 'nowhere')).toBeNull();
    });

    test('plays none after a network never built, whose history is its plan', () => {
      expect(videoPlanOf(plans, true, 'idea')).toBeNull();
    });
  });

  describe('shownFor', () => {
    test('fades in at the start, holds, and fades out at the end', () => {
      expect(shownFor(0, 4000, 500)).toBe(0);
      expect(shownFor(250, 4000, 500)).toBe(0.5);
      expect(shownFor(2000, 4000, 500)).toBe(1);
      expect(shownFor(3750, 4000, 500)).toBe(0.5);
      expect(shownFor(4000, 4000, 500)).toBe(0);
    });
  });

  describe('historySpan', () => {
    test("spans the year the network opened to its last change's, a plan built on it left out", () => {
      expect(historySpan({ from: toTimestamp('1960-11-06'), to: toTimestamp('2023-01-01') })).toBe('1960 – 2023');
      // The tiny network's first line opened in 1900, a year after its history starts; pink became a line of its own last.
      expect(historySpan(NetworkFacts.create(asCity(tinyNetwork()), { plan: planId('extension') }).span())).toBe('1900 – 1990');
    });

    test('names the one year of a history in one year, and nothing for a network never built', () => {
      expect(historySpan({ from: toTimestamp('1960-11-06'), to: toTimestamp('1960-12-01') })).toBe('1960');
      expect(historySpan(null)).toBe('');
    });
  });

  describe('videoPaddingOf', () => {
    test('keeps room for the date above and the caption below, more below, in proportion to the size', () => {
      expect(videoPaddingOf({ width: 1920, height: 1080 }, 'playing')).toEqual({ top: 173, bottom: 281, left: 154, right: 154 });
      expect(videoPaddingOf({ width: 1080, height: 1920 }, 'playing').bottom).toBe(499);
    });

    test("keeps a plan's end card clear down one side, the network given the rest", () => {
      const { left, right, top } = videoPaddingOf({ width: 1920, height: 1080 }, 'finale');
      expect(left).toBeGreaterThan(right);
      expect(top).toBeLessThan(videoPaddingOf({ width: 1920, height: 1080 }, 'whole').top);
    });

    test.each([
      { width: 1920, height: 1080 },
      { width: 1080, height: 1920 },
    ])('keeps the network off the panels and the plan card as they are laid out, at $width by $height', size => {
      // Each stands in from the frame's edge: the panels by 2.5vmin, the plan's card by 5.
      const edge = Math.min(size.width, size.height) / 100;
      expect(videoPaddingOf(size, 'insights').left).toBeGreaterThan((size.width * INSIGHTS_COLUMN_VW) / 100 + 2.5 * edge);
      expect(videoPaddingOf(size, 'insights').right).toBeGreaterThan((size.width * INSIGHTS_COLUMN_VW) / 100 + 2.5 * edge);
      expect(videoPaddingOf(size, 'finale').left).toBeGreaterThan((size.width * PLAN_END_VW) / 100 + 5 * edge);
    });
  });

  describe('pageStateOf', () => {
    test('tells a recorder loading, ready and over as they are, and every scene between as playing', () => {
      expect(pageStateOf('loading', true)).toBe('loading');
      expect(pageStateOf('ready', true)).toBe('ready');
      expect(['title', 'history', 'planTitle', 'plan', 'overview', 'end'].map(scene => pageStateOf(scene as 'title', true))).toEqual(
        Array.from({ length: 6 }, () => 'playing'),
      );
      expect(pageStateOf('done', true)).toBe('done');
    });

    test("is not ready while the city's outline is still coming: its coverage would miss the take", () => {
      expect(pageStateOf('ready', false)).toBe('loading');
    });
  });

  describe('videoLayersOf', () => {
    const still = { cut: 'full' as const, planned: false, tilted: true, elapsed: 0, sinceCaption: 0, sinceCaptionGone: null };

    test('shows the title over its scene alone, fading in and out', () => {
      expect(videoLayersOf({ ...still, scene: 'title', elapsed: TITLE_MS / 2 }).title).toBe(1);
      expect(videoLayersOf({ ...still, scene: 'title', elapsed: TITLE_MS }).title).toBe(0);
      expect(videoLayersOf({ ...still, scene: 'history', elapsed: TITLE_MS / 2 }).title).toBe(0);
    });

    test('names the plan as it starts to play, fading in and out, and not after', () => {
      expect(videoLayersOf({ ...still, scene: 'plan', elapsed: PLAN_INTRO_MS / 2 }).planIntro).toBe(1);
      expect(videoLayersOf({ ...still, scene: 'plan', elapsed: PLAN_INTRO_MS }).planIntro).toBe(0);
      expect(videoLayersOf({ ...still, scene: 'overview', elapsed: PLAN_INTRO_MS / 2 }).planIntro).toBe(0);
    });

    test('shows the minimap while the history and the plan play, and takes it out as the whole network comes', () => {
      expect(videoLayersOf({ ...still, scene: 'history', elapsed: FADE_MS / 2 }).minimap).toBe(0.5);
      expect(videoLayersOf({ ...still, scene: 'plan', elapsed: FADE_MS }).minimap).toBe(1);
      expect(videoLayersOf({ ...still, scene: 'overview', elapsed: FADE_MS / 2 }).minimap).toBe(0.5);
      expect(videoLayersOf({ ...still, scene: 'overview', elapsed: FADE_MS }).minimap).toBe(0);
      expect(['title', 'insights', 'end'].map(scene => videoLayersOf({ ...still, scene: scene as 'end' }).minimap)).toEqual([0, 0, 0]);
    });

    test('hazes the far city with the minimap, while the map plays tilted, and never over a flat map', () => {
      expect(videoLayersOf({ ...still, scene: 'history', elapsed: FADE_MS / 2 }).haze).toBe(0.5);
      expect(videoLayersOf({ ...still, scene: 'plan', elapsed: FADE_MS }).haze).toBe(1);
      expect(videoLayersOf({ ...still, scene: 'overview', elapsed: FADE_MS }).haze).toBe(0);
      expect(videoLayersOf({ ...still, tilted: false, scene: 'history', elapsed: FADE_MS }).haze).toBe(0);
    });

    test('brings the date in with the history and keeps it to the end card, the end card fading in beside it', () => {
      expect(videoLayersOf({ ...still, scene: 'history', elapsed: FADE_MS / 2 }).date).toBe(0.5);
      expect(['insights', 'plan', 'overview', 'end'].map(scene => videoLayersOf({ ...still, scene: scene as 'plan' }).date)).toEqual([1, 1, 1, 1]);
      expect(videoLayersOf({ ...still, scene: 'overview' }).end).toBe(0);
      expect(videoLayersOf({ ...still, scene: 'end', elapsed: FADE_MS / 2 }).end).toBe(0.5);
      expect(videoLayersOf({ ...still, scene: 'end', elapsed: FADE_MS }).end).toBe(1);
    });

    test("ends on the outro: the date and the end card out, the map dimmed under YouTube's end screen to the video's end", () => {
      expect(videoLayersOf({ ...still, scene: 'end' }).dim).toBe(0);
      const outro = (elapsed: number) => videoLayersOf({ ...still, scene: 'outro', elapsed });
      expect([outro(FADE_MS / 2).date, outro(FADE_MS / 2).end]).toEqual([0.5, 0.5]);
      expect([outro(FADE_MS).date, outro(FADE_MS).end, outro(FADE_MS).totals]).toEqual([0, 0, 0]);
      expect([outro(WHOLE_FIT_MS / 2).dim, outro(WHOLE_FIT_MS).dim]).toEqual([0.5, 1]);
      expect(videoLayersOf({ ...still, scene: 'done' })).toMatchObject({ date: 0, end: 0, dim: 1, caption: 0, minimap: 0 });
    });

    test('keeps a Short on its end card when it is over: it has no outro', () => {
      expect(videoLayersOf({ ...still, cut: 'short', scene: 'done' })).toMatchObject({ date: 1, end: 1, dim: 0 });
    });

    test("takes the date card out as a plan's end card comes, which says all it does", () => {
      const planned = { ...still, planned: true };
      expect(videoLayersOf({ ...planned, scene: 'overview' }).date).toBe(1);
      expect(videoLayersOf({ ...planned, scene: 'end', elapsed: FADE_MS / 2 }).date).toBe(0.5);
      expect(videoLayersOf({ ...planned, scene: 'end', elapsed: FADE_MS }).date).toBe(0);
      expect(videoLayersOf({ ...planned, scene: 'done' }).date).toBe(0);
    });

    test('takes the totals out as the panels come, which say them, and brings them back as a plan plays', () => {
      expect(videoLayersOf({ ...still, scene: 'overview' }).totals).toBe(1);
      expect(videoLayersOf({ ...still, scene: 'insights', elapsed: FADE_MS / 2 }).totals).toBe(0.5);
      expect(videoLayersOf({ ...still, scene: 'insights', elapsed: FADE_MS }).totals).toBe(0);
      expect(['end', 'done'].map(scene => videoLayersOf({ ...still, scene: scene as 'end' }).totals)).toEqual([0, 0]);
      expect(videoLayersOf({ ...still, planned: true, scene: 'plan', elapsed: FADE_MS / 2 }).totals).toBe(0.5);
    });

    test("keeps the totals whole as a plan's end card comes, for the card to fade as one", () => {
      expect(videoLayersOf({ ...still, planned: true, scene: 'end', elapsed: FADE_MS / 2 }).totals).toBe(1);
    });

    test('fades a caption in as its change starts and out once it goes, never more than the date', () => {
      const playing = { scene: 'history' as const, cut: 'full' as const, planned: false, tilted: true, elapsed: 10_000 };
      expect(videoLayersOf({ ...playing, sinceCaption: FADE_MS / 2, sinceCaptionGone: null }).caption).toBe(0.5);
      expect(videoLayersOf({ ...playing, sinceCaption: 5000, sinceCaptionGone: null }).caption).toBe(1);
      expect(videoLayersOf({ ...playing, sinceCaption: 5000, sinceCaptionGone: FADE_MS }).caption).toBe(0);
      expect(videoLayersOf({ ...playing, elapsed: FADE_MS / 4, sinceCaption: 5000, sinceCaptionGone: null }).caption).toBe(0.25);
    });

    test('shows a Short no minimap and no captions, and its totals go as its end card comes, which says them', () => {
      const short = { ...still, cut: 'short' as const, elapsed: 10_000, sinceCaption: 5000 };
      expect(videoLayersOf({ ...short, scene: 'history' })).toMatchObject({ minimap: 0, caption: 0, date: 1, totals: 1 });
      expect(videoLayersOf({ ...short, scene: 'end', elapsed: FADE_MS / 2 })).toMatchObject({ totals: 0.5, end: 0.5, date: 1 });
      expect(videoLayersOf({ ...short, scene: 'done' })).toMatchObject({ totals: 0, end: 1, date: 1 });
    });
  });

  describe('videoMapPropsOf', () => {
    const facts = NetworkFacts.create(asCity(tinyNetwork()));
    const size = { width: 1920, height: 1080 };
    const input = { facts, size, viewMode: '3d' as const, time: facts.playheads.end(), speed: VIDEO_SPEED, boundary: AROUND_TINY };

    test("shows the network dark, seen as asked while it plays, following every change, never still, at the beat's pace, without street names, each station by its own name first, a plan bold, framing clear of what lies over it", () => {
      const props = videoMapPropsOf({ ...input, framing: 'playing' });
      expect(props).toEqual({
        facts,
        text: VIDEO_MAP_TEXT,
        time: facts.playheads.end(),
        theme: 'dark',
        viewMode: '3d',
        overlay: null,
        boundary: AROUND_TINY,
        speed: VIDEO_SPEED,
        camera: 'follow',
        drift: true,
        streetLabels: false,
        boldPlans: true,
        padding: videoPaddingOf(size, 'playing'),
      });
      expect(props.text.names({ name: 'D', otherNames: ['Д'] })).toEqual({ name: 'Д', otherNames: ['D'] });
    });

    test("lies flat between the panels, the city's coverage drawn within its outline, where it has one", () => {
      expect(videoMapPropsOf({ ...input, framing: 'insights' })).toMatchObject({
        viewMode: '2d',
        overlay: { kind: 'coverage', metres: COVERAGE_DEFAULT_METRES },
        padding: videoPaddingOf(size, 'insights'),
      });
      expect(videoMapPropsOf({ ...input, framing: 'insights', boundary: null }).overlay).toBeNull();
    });

    test('opens close in, seen as asked, then flat on the whole network, as large as the frame takes it, nothing drawn over its lines', () => {
      expect(videoMapPropsOf({ ...input, framing: 'closeUp' })).toMatchObject({ viewMode: '3d', overlay: null });
      const opening = videoMapPropsOf({ ...input, framing: 'opening' });
      expect(opening).toMatchObject({ viewMode: '2d', overlay: null });
      expect(opening.padding?.top).toBeLessThan(videoPaddingOf(size, 'whole').top);
    });

    test('lies flat for the whole network, nothing drawn over its lines', () => {
      expect(videoMapPropsOf({ ...input, framing: 'whole' })).toMatchObject({
        viewMode: '2d',
        overlay: null,
        padding: videoPaddingOf(size, 'whole'),
      });
    });

    test("holds a Short's whole network flat in its tall frame, its camera free as it plays", () => {
      const tall = { width: 1080, height: 1920 };
      expect(videoMapPropsOf({ ...input, size: tall, framing: 'timelapse' })).toMatchObject({
        viewMode: '2d',
        camera: 'free',
        overlay: null,
        padding: videoPaddingOf(tall, 'timelapse'),
      });
    });

    test("lies flat in a plan's finale, however it was asked to be seen, clear of its end card, today's coverage and what the plan gains drawn", () => {
      expect(videoMapPropsOf({ ...input, framing: 'finale' })).toMatchObject({
        viewMode: '2d',
        overlay: { kind: 'coverage', metres: COVERAGE_DEFAULT_METRES, gain: true },
        padding: videoPaddingOf(size, 'finale'),
      });
      expect(videoMapPropsOf({ ...input, framing: 'finale', boundary: null }).overlay).toBeNull();
    });
  });

  describe('videoAskedOf', () => {
    test('reads what the address asks: the plan as written, flat only if asked, a speed offered, a value repeated none', () => {
      expect(videoAskedOf({})).toEqual({ plan: null, view: '3d', speed: VIDEO_SPEED });
      expect(videoAskedOf({ plan: 'kyiv-2070', view: '2d', speed: '2' })).toEqual({ plan: 'kyiv-2070', view: '2d', speed: 2 });
      expect(videoAskedOf({ speed: '1.25', view: '3d' })).toMatchObject({ view: '3d', speed: 1.25 });
      expect(videoAskedOf({ speed: '3' }).speed).toBe(VIDEO_SPEED);
      expect(videoAskedOf({ plan: ['kept', 'other'], speed: ['2'] })).toMatchObject({ plan: null, speed: VIDEO_SPEED });
    });
  });

  describe('videoQueryOf', () => {
    test('writes what is asked as the address reads it back, the speed only if not the video’s own', () => {
      expect(videoQueryOf({ plan: 'kyiv-2070', view: '3d', speed: VIDEO_SPEED })).toBe('plan=kyiv-2070');
      expect(videoQueryOf({ plan: null, view: '3d', speed: VIDEO_SPEED })).toBe('');
      const asked = { plan: 'kyiv-2070', view: '2d' as const, speed: 1.25 };
      expect(videoQueryOf(asked)).toBe('plan=kyiv-2070&view=2d&speed=1.25');
      expect(videoAskedOf(Object.fromEntries(new URLSearchParams(videoQueryOf(asked))))).toEqual(asked);
    });
  });

  describe('videoAddressOf', () => {
    test("opens the city's video as it is recorded, as asked, with no ? for nothing asked", () => {
      expect(videoAddressOf('kyiv', { plan: 'kyiv-2070', view: '2d', speed: VIDEO_SPEED })).toBe('/kyiv/video/preview?plan=kyiv-2070&view=2d');
      expect(videoAddressOf('kyiv', { plan: null, view: '3d', speed: VIDEO_SPEED })).toBe('/kyiv/video/preview');
    });
  });

  describe('videoSetupAddressOf', () => {
    test("opens the city's video setup as asked, at the slash the site writes a page with", () => {
      expect(videoSetupAddressOf('london', { plan: null, view: '2d', speed: 2 })).toBe('/london/video/?view=2d&speed=2');
      expect(videoSetupAddressOf('kyiv', { plan: null, view: '3d', speed: VIDEO_SPEED })).toBe('/kyiv/video/');
    });
  });

  describe('spokenAddress', () => {
    test('says an address without its scheme or its last slash', () => {
      expect(spokenAddress('https://example.org/')).toBe('example.org');
      expect(spokenAddress('http://localhost:5180/')).toBe('localhost:5180');
    });
  });
});
