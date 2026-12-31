import { COVERAGE_DEFAULT_METRES } from '@raillineage/engine/coverage.constants';
import { NetworkFacts } from '@raillineage/engine/facts.service';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { asCity, lineId, planId } from '@raillineage/parser/testing/ids';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import { videoFilmOf, videoShotsOf } from '~/features/video/film.utils';
import {
  FINALE_RISE_MS,
  OPENING_REVEAL_MS,
  SCENE_MS,
  SHORT_HISTORY_SECONDS,
  VIDEO_PLAN_PACE,
  VIDEO_SPEED,
  WHOLE_FIT_MS,
} from '~/features/video/video.constants';
import type { VideoFraming, VideoScene } from '~/features/video/video.types';
import { sceneMsOf, videoPaddingOf, videoScriptOf } from '~/features/video/video.utils';
import { narrationOf } from '~/features/video/voice/voice.utils';

/**
 * How long a scene that holds the network shows, with nothing said over it.
 *
 * @param scene - The scene.
 * @returns Seconds.
 */
const heldFor = (scene: VideoScene): number => (SCENE_MS[scene] ?? 0) / 1000;

/** How long each scene that holds the network shows, seconds. */
const [TITLE, OVERVIEW, INSIGHTS, END, OUTRO] = [heldFor('title'), heldFor('overview'), heldFor('insights'), heldFor('end'), heldFor('outro')] as const;

describe('FilmUtils', () => {
  const size = { width: 1920, height: 1080 };
  const tall = { width: 1080, height: 1920 };
  const built = NetworkFacts.create(asCity(tinyNetwork()));
  const planned = NetworkFacts.create(asCity(tinyNetwork()), { plan: planId('extension') });
  const plan = required(built.plans()[0], 'a plan');
  const silent = narrationOf([], {});
  const said = { narration: silent, closing: silent };
  const speeds = { history: 2, plan: 3 };
  const [end, start] = [built.playheads.end(), built.playheads.start()];
  const heart = built.asOf(end).heart();

  /**
   * The room a framing keeps in a frame.
   *
   * @param framing - The framing.
   * @param frame - The frame's size.
   * @returns The room.
   */
  const roomOf = (framing: VideoFraming, frame = size) => videoPaddingOf(frame, framing);

  describe('videoShotsOf', () => {
    test('shoots the whole video beat by beat on the network as built: close in at its heart as asked at once, rising to it whole and flat as the title shows, the history played from its start, the network held at its end after it, drawn back to whole as the framing changes, its coverage drawn with the panels', () => {
      const script = videoScriptOf(null, 'full');
      const shots = videoShotsOf(script, { built, planned: null }, { viewMode: '3d', size }, speeds, silent);
      expect(heart).not.toBeNull();
      expect(shots.map(shot => shot.shows)).toEqual([
        { holds: end, seconds: 0, move: { closesUp: heart, ms: 0 } },
        { holds: end, seconds: TITLE, move: { frames: 'network', ms: OPENING_REVEAL_MS } },
        { plays: start, speed: speeds.history },
        { holds: end, seconds: OVERVIEW, move: { frames: 'network', ms: WHOLE_FIT_MS } },
        { holds: end, seconds: INSIGHTS, move: { frames: 'network', ms: WHOLE_FIT_MS } },
        { holds: end, seconds: END, move: null },
        { holds: end, seconds: OUTRO, move: { frames: 'network', ms: WHOLE_FIT_MS } },
        { holds: end, seconds: 0, move: null },
      ]);
      expect(shots.every(shot => shot.facts === built)).toBe(true);
      // Seen as asked close in and while it plays, flat for the rest; following every change, drifting while nothing moves it.
      expect(shots.map(shot => shot.seen)).toEqual(
        script.map(({ framing }) => ({
          viewMode: framing === 'closeUp' || framing === 'playing' ? '3d' : '2d',
          camera: 'follow',
          drift: true,
          padding: roomOf(framing),
        })),
      );
      const coverage = { kind: 'coverage', metres: COVERAGE_DEFAULT_METRES };
      expect(shots.map(shot => shot.overlay)).toEqual([null, null, null, null, coverage, coverage, null, null]);
    });

    test("lays the video's plan on where its beats lay it: it opens on it built, plays it from its start at its own speed, rises slowly to it whole in its finale and frames it no more, today's coverage and what it gains drawn, its end card held for its closing", () => {
      const script = videoScriptOf(plan, 'full');
      const closing = narrationOf(['It adds a station.', 'It reaches more of the city.'], { 'It adds a station.': 8, 'It reaches more of the city.': 9 });
      const shots = videoShotsOf(script, { built, planned }, { viewMode: '2d', size }, speeds, closing);
      expect(shots.map(shot => (shot.facts === planned ? 'planned' : 'built'))).toEqual([
        'planned',
        'planned',
        'built',
        'built',
        'built',
        'planned',
        'planned',
        'planned',
        'planned',
        'planned',
      ]);
      const planEnd = planned.playheads.end();
      expect(shots[0]?.shows).toEqual({ holds: planEnd, seconds: 0, move: { closesUp: planned.asOf(planEnd).heart(), ms: 0 } });
      expect(shots.slice(5).map(shot => shot.shows)).toEqual([
        { plays: planned.playheads.start(), speed: speeds.plan },
        { holds: planEnd, seconds: OVERVIEW, move: { frames: 'network', ms: FINALE_RISE_MS } },
        { holds: planEnd, seconds: (sceneMsOf('end', closing) ?? 0) / 1000, move: null },
        { holds: planEnd, seconds: OUTRO, move: null },
        { holds: planEnd, seconds: 0, move: null },
      ]);
      expect(sceneMsOf('end', closing)).toBeGreaterThan(END * 1000);
      expect(shots.slice(6).map(shot => shot.seen)).toEqual(
        shots.slice(6).map(() => ({ viewMode: '2d', camera: 'follow', drift: true, padding: roomOf('finale') })),
      );
      expect(shots.slice(6).map(shot => shot.overlay)).toEqual(shots.slice(6).map(() => ({ kind: 'coverage', metres: COVERAGE_DEFAULT_METRES, gain: true })));
      expect(shots[5]?.overlay).toBeNull();
    });

    test('opens on the whole network at once where it ends with no station on the map', () => {
      const network = tinyNetwork();
      // Every line closed by 1999.
      for (const segment of network.segments) for (const line of Object.values(segment.lines)) line.close ??= '1999-01-01';
      const closed = NetworkFacts.create(asCity(network));
      const [ready] = videoShotsOf(videoScriptOf(null, 'full'), { built: closed, planned: null }, { viewMode: '3d', size }, speeds, silent);
      expect(ready?.shows).toEqual({ holds: closed.playheads.end(), seconds: 0, move: { frames: 'network', ms: 0 } });
    });

    test("holds a Short's whole network flat in its tall frame, its camera free as it plays, and frames it no more after the title", () => {
      const script = videoScriptOf(null, 'short');
      const shots = videoShotsOf(script, { built, planned: null }, { viewMode: '3d', size: tall }, speeds, silent);
      expect(shots.map(shot => shot.seen.viewMode)).toEqual(['3d', '2d', '2d', '2d', '2d']);
      expect(shots.map(shot => shot.seen.camera)).toEqual(['follow', 'free', 'free', 'free', 'free']);
      expect(shots.slice(1).map(shot => shot.seen.padding)).toEqual(shots.slice(1).map(() => roomOf('timelapse', tall)));
      expect(shots.map(shot => ('holds' in shot.shows ? shot.shows.move : 'plays'))).toEqual([
        { closesUp: heart, ms: 0 },
        { frames: 'network', ms: OPENING_REVEAL_MS },
        'plays',
        null,
        null,
      ]);
      expect(shots.map(shot => shot.overlay)).toEqual(shots.map(() => null));
    });

    test('takes no plan the video plays without its network laid', () => {
      expect(() => videoShotsOf(videoScriptOf(plan, 'full'), { built, planned: null }, { viewMode: '3d', size }, speeds, silent)).toThrow(
        'Missing the network with its plan laid on it',
      );
    });
  });

  describe('videoFilmOf', () => {
    test("plays the whole video's history at the speed asked and its plan faster, at its pace, each beat after the one before", () => {
      const script = videoScriptOf(plan, 'full');
      const film = videoFilmOf(script, { built, planned }, { viewMode: '3d', size, speed: 2 }, said);
      const speedIn = (scene: string) => film.propsAt(film.startOf(script.findIndex(beat => beat.scene === scene)) + 0.1).speed;
      expect([speedIn('history'), speedIn('plan'), speedIn('overview')]).toEqual([2, 2 * VIDEO_PLAN_PACE, 1]);
      expect(film.shots).toHaveLength(script.length);
      for (const place of script.keys()) expect(film.startOf(place + 1 < script.length ? place + 1 : place)).toBeGreaterThanOrEqual(film.startOf(place));
      expect(film.secondsOf(script.findIndex(beat => beat.scene === 'insights'))).toBe(INSIGHTS);
    });

    test("plays a Short's history in its length, whatever the speed asked, and never slower than a video's own", () => {
      const script = videoScriptOf(null, 'short');
      const filmed = (facts: NetworkFacts, speed: number) => videoFilmOf(script, { built: facts, planned: null }, { viewMode: '3d', size: tall, speed }, said);
      const [asked, faster] = [filmed(built, VIDEO_SPEED), filmed(built, 2)];
      const history = script.findIndex(beat => beat.scene === 'history');
      expect(asked.secondsOf(history)).toBeCloseTo(SHORT_HISTORY_SECONDS);
      expect(faster.secondsOf(history)).toBeCloseTo(SHORT_HISTORY_SECONDS);
      const playing = asked.propsAt(asked.startOf(history) + 0.1).speed;
      expect(playing).toBeGreaterThan(VIDEO_SPEED);
      expect(faster.propsAt(faster.startOf(history) + 0.1).speed).toBeCloseTo(playing);
      // A history so short it would play slower in its length plays at a video's own.
      const blue = filmed(NetworkFacts.create(asCity(tinyNetwork()), { hidden: [lineId('red'), lineId('pink'), lineId('green')] }), 2);
      expect(blue.propsAt(blue.startOf(history) + 0.1).speed).toBe(VIDEO_SPEED);
      expect(blue.secondsOf(history)).toBeLessThan(SHORT_HISTORY_SECONDS);
    });

    test('slows a plan evenly to say all its narration over it, and plays it at its pace where it fits', () => {
      const script = videoScriptOf(plan, 'full');
      const placed = script.findIndex(beat => beat.scene === 'plan');
      const asked = { viewMode: '3d' as const, size, speed: 2 };
      const own = videoFilmOf(script, { built, planned }, asked, said);
      const narration = narrationOf(['Red runs on.', 'It reaches E.'], { 'Red runs on.': 4, 'It reaches E.': 3 });
      expect(own.secondsOf(placed)).toBeLessThan(narration.seconds);
      const slowed = videoFilmOf(script, { built, planned }, asked, { narration, closing: silent });
      expect(slowed.secondsOf(placed)).toBeCloseTo(narration.seconds);
      expect(slowed.propsAt(slowed.startOf(placed) + 0.1).speed).toBeLessThan(2 * VIDEO_PLAN_PACE);
      // Its history as it was.
      expect(slowed.secondsOf(2)).toBe(own.secondsOf(2));
      // Played slower as asked, it lasts longer than a word and its gaps take.
      const slower = { ...asked, speed: 1 };
      const brief = narrationOf(['Red.'], { 'Red.': 0.1 });
      expect(brief.seconds).toBeLessThan(videoFilmOf(script, { built, planned }, slower, said).secondsOf(placed));
      const fits = videoFilmOf(script, { built, planned }, slower, { narration: brief, closing: silent });
      expect(fits.propsAt(fits.startOf(placed) + 0.1).speed).toBe(VIDEO_PLAN_PACE);
    });
  });
});
