import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import { composedOf, PLAN, projectOf } from '@test/support/composition.utils';
import { FRAMINGS, PLAN_INTRO_MS, TITLE_MS, WHOLE_FIT_MS } from '~/features/video/composition/composition.constants';
import type { PlacedClip, VideoClip, VideoComposition } from '~/features/video/composition/composition.types';
import { countedIn, runAt, runsOf, shownIn, videoLayersOf } from '~/features/video/composition/pieces.utils';
import { FADE_MS } from '~/features/video/video.constants';
import { narrationOf } from '~/features/video/voice/voice.utils';

/** A fade, seconds. */
const FADE = FADE_MS / 1000;

/** Halfway through a fade, in or out. */
const HALF = expect.closeTo(0.5);

/**
 * A clip placed by hand: from a start, for some seconds, showing some pieces.
 *
 * @param place - Its place among the clips.
 * @param start - When it starts, seconds.
 * @param seconds - How long it lasts.
 * @param pieces - What it shows: the pieces it carries, and its own.
 * @returns The clip, placed.
 */
const placedAt = (place: number, start: number, seconds: number, pieces: Partial<VideoClip['pieces']>): PlacedClip => ({
  label: `Clip ${place}`,
  network: 'built',
  shots: [{ framing: FRAMINGS.whole, shows: { holdsMs: seconds * 1000, afterWordsMs: null } }],
  pieces: { shows: [], own: [], ...pieces },
  sounds: [],
  music: null,
  says: [],
  place,
  firstShot: place,
  start,
  seconds,
  said: narrationOf([], {}),
});

/**
 * When a composed video's first clip of a name starts.
 *
 * @param composition - The video composed.
 * @param label - What the clip is called.
 * @returns Seconds into the video.
 */
const startOf = (composition: VideoComposition, label: string): number =>
  required(
    composition.clips.find(clip => clip.label === label),
    `the clip ${label}`,
  ).start;

/**
 * How much of each piece over the map shows at a time of a composed video, nothing captioned.
 *
 * @param composition - The video composed.
 * @param seconds - Seconds into it.
 * @param tilted - Whether the map is seen in 3D.
 * @returns The layers.
 */
const layersAt = (composition: VideoComposition, seconds: number, tilted = true) => videoLayersOf(composition.runs, { seconds, tilted, captioned: null });

describe('PiecesUtils', () => {
  // Five clips: the date over the second and third, and the last; the panels over the second and third; the
  // map dimmed over the fourth; the second its title for three seconds.
  const runs = runsOf([
    placedAt(0, 0, 2, {}),
    placedAt(1, 2, 3, { shows: ['date', 'panels'], own: [{ piece: 'title', forMs: 3000 }] }),
    placedAt(2, 5, 4, { shows: ['date', 'panels'] }),
    placedAt(3, 9, 1, { shows: ['dim'] }),
    placedAt(4, 10, 2, { shows: ['date'] }),
  ]);

  describe('runsOf', () => {
    test("runs a carried piece through each row of clips that shows it, from the first one's start to a fade after the next comes; one to the last clip never goes", () => {
      expect(runs.date).toEqual([
        { from: 2, to: 9 + FADE, inMs: FADE_MS, outMs: FADE_MS, clip: 1 },
        { from: 10, to: Infinity, inMs: FADE_MS, outMs: FADE_MS, clip: 4 },
      ]);
      expect(runs.minimap).toEqual([]);
    });

    test('takes the panels off with their last clip, fading out before its end, and dims the map as slowly as the camera draws back', () => {
      expect(runs.panels).toEqual([{ from: 2, to: 9, inMs: FADE_MS, outMs: FADE_MS, clip: 1 }]);
      expect(runs.dim).toEqual([{ from: 9, to: 10 + FADE, inMs: WHOLE_FIT_MS, outMs: FADE_MS, clip: 3 }]);
    });

    test("runs a clip's own piece from its start for as long as it says, its fades within", () => {
      expect(runs.title).toEqual([{ from: 2, to: 5, inMs: FADE_MS, outMs: FADE_MS, clip: 1 }]);
      expect(runs.planIntro).toEqual([]);
    });
  });

  describe('runAt', () => {
    test('finds the run from before a time to after it, none at its end, and one that never goes after the video', () => {
      expect([runAt(runs.date, 2), runAt(runs.date, 9 + FADE / 2), runAt(runs.date, 100)]).toEqual([runs.date[0], runs.date[0], runs.date[1]]);
      expect([runAt(runs.date, 1.9), runAt(runs.date, 9 + FADE), runAt(runs.date, 9.8)]).toEqual([null, null, null]);
    });
  });

  describe('shownIn', () => {
    test('fades a piece in from its run start and out to its end, shows nothing outside it, and all of it to the end of one that never goes', () => {
      expect([2, 2 + FADE / 2, 5, 9 + FADE / 2, 9 + FADE, 1, 12].map(seconds => shownIn(runs.date, seconds))).toEqual([0, HALF, 1, HALF, 0, 0, 1]);
      expect(shownIn(runs.dim, 9 + WHOLE_FIT_MS / 2000)).toBeCloseTo(0.5);
    });
  });

  describe('countedIn', () => {
    test('counts from its run start, and rests while it does not show', () => {
      expect([countedIn(runs.panels, 2.5), countedIn(runs.panels, 1), countedIn(runs.panels, 9)]).toEqual([500, Infinity, Infinity]);
    });
  });

  describe('videoLayersOf', () => {
    test('shows each piece as its runs have it, and the haze with the minimap only while the map is tilted', () => {
      const shown = runsOf([placedAt(0, 0, 4, { shows: ['minimap', 'date'] })]);
      expect(videoLayersOf(shown, { seconds: FADE / 2, tilted: true, captioned: null })).toMatchObject({ minimap: HALF, haze: HALF, date: HALF, end: 0 });
      expect(videoLayersOf(shown, { seconds: 2, tilted: false, captioned: null })).toMatchObject({ minimap: 1, haze: 0 });
    });

    test('fades a caption in as its change starts and out once it ends, never more than the date, and shows none for no change', () => {
      const step = { ...required(composedOf(projectOf('full')).captioned[0], 'a change captioned'), start: 10, drawStart: 10, end: 15 };
      const dated = runsOf([placedAt(0, 0, 40, { shows: ['date'] })]);
      const captionAt = (seconds: number) => videoLayersOf(dated, { seconds, tilted: true, captioned: step }).caption;
      expect([captionAt(10 + FADE / 2), captionAt(12), captionAt(15 + FADE / 2), captionAt(15 + FADE)]).toEqual([HALF, 1, HALF, expect.closeTo(0)]);
      const dateComing = runsOf([placedAt(0, 10.2, 40, { shows: ['date'] })]);
      expect(videoLayersOf(dateComing, { seconds: 10.5, tilted: true, captioned: step }).caption).toBeCloseTo(0.5);
      expect(videoLayersOf(dated, { seconds: 12, tilted: true, captioned: null }).caption).toBe(0);
    });
  });

  describe('on a whole video', () => {
    const plain = composedOf(projectOf('full'));
    const planned = composedOf(projectOf('full', { plan: PLAN }));
    const short = composedOf(projectOf('short'));

    test('shows the title over its opening alone, and names a plan as it starts to play, and not after', () => {
      const history = startOf(plain, 'History');
      expect([TITLE_MS / 2000, TITLE_MS / 1000, history + 1].map(seconds => layersAt(plain, seconds).title)).toEqual([1, 0, 0]);
      const plan = startOf(planned, 'Plan');
      expect([plan + PLAN_INTRO_MS / 2000, plan + PLAN_INTRO_MS / 1000].map(seconds => layersAt(planned, seconds).planIntro)).toEqual([1, 0]);
      expect(layersAt(plain, history + 1).planIntro).toBe(0);
    });

    test('shows the minimap while the history and the plan play, hazing the far city with it, and takes it out as the whole network comes', () => {
      const [history, whole] = [startOf(plain, 'History'), startOf(plain, 'Whole network')];
      expect([layersAt(plain, history + FADE / 2).minimap, layersAt(plain, history + FADE / 2).haze, layersAt(plain, history + FADE, false).haze]).toEqual([
        HALF,
        HALF,
        0,
      ]);
      expect([layersAt(plain, whole + FADE / 2).minimap, layersAt(plain, whole + FADE).minimap, layersAt(plain, whole + FADE).haze]).toEqual([HALF, 0, 0]);
      expect(layersAt(planned, startOf(planned, 'Plan') + 1).minimap).toBe(1);
      expect([TITLE_MS / 2000, startOf(plain, 'Numbers') + 1].map(seconds => layersAt(plain, seconds).minimap)).toEqual([0, 0]);
    });

    test('brings the date in with the history and keeps it to the end card, which fades in under it; the outro takes them out, dimming the map to the end', () => {
      const [history, end, outro] = [startOf(plain, 'History'), startOf(plain, 'End card'), startOf(plain, 'Outro')];
      expect([TITLE_MS / 2000, history + FADE / 2, startOf(plain, 'Numbers') + 1, end + 1].map(seconds => layersAt(plain, seconds).date)).toEqual([
        0,
        HALF,
        1,
        1,
      ]);
      expect([end - 1, end + FADE / 2, end + 1].map(seconds => layersAt(plain, seconds).end)).toEqual([0, HALF, 1]);
      expect(layersAt(plain, outro + FADE / 2)).toMatchObject({ date: HALF, end: HALF, dim: expect.closeTo(0.15) });
      expect(layersAt(plain, outro + WHOLE_FIT_MS / 1000)).toMatchObject({ date: 0, end: 0, totals: 0, dim: expect.closeTo(1) });
      expect(layersAt(plain, plain.length)).toMatchObject({ date: 0, end: 0, dim: 1, minimap: 0 });
    });

    test('keeps a Short on its end card and its date when it is over, with no minimap and no outro', () => {
      const history = required(
        short.clips.find(clip => clip.label === 'History'),
        "the Short's history",
      );
      const end = startOf(short, 'End card');
      expect(layersAt(short, history.start + history.seconds / 2)).toMatchObject({ minimap: 0, date: 1, totals: 1 });
      expect(layersAt(short, end + FADE / 2)).toMatchObject({ totals: HALF, end: HALF, date: 1 });
      expect(layersAt(short, short.length)).toMatchObject({ date: 1, end: 1, totals: 0, dim: 0 });
    });

    test("takes the date card out as a plan's end card comes, which says all it does, its totals whole for the card to fade as one", () => {
      const end = startOf(planned, 'End card');
      expect(layersAt(planned, end - 1)).toMatchObject({ date: 1, planEnd: 0 });
      expect(layersAt(planned, end + FADE / 2)).toMatchObject({ date: HALF, totals: 1, planEnd: HALF, end: 0 });
      expect(layersAt(planned, end + 1)).toMatchObject({ date: 0, planEnd: 1 });
      expect(layersAt(planned, planned.length)).toMatchObject({ date: 0, planEnd: 0, dim: 1 });
    });

    test('takes the totals out as the panels come, which say them, and brings them back as a plan plays', () => {
      const [numbers, plan] = [startOf(planned, 'Numbers'), startOf(planned, 'Plan')];
      expect([numbers - 1, numbers + FADE / 2, numbers + 1].map(seconds => layersAt(planned, seconds).totals)).toEqual([1, HALF, 0]);
      expect(layersAt(plain, startOf(plain, 'End card') + 1).totals).toBe(0);
      expect([plan + FADE / 2, plan + 1].map(seconds => layersAt(planned, seconds).totals)).toEqual([HALF, 1]);
    });
  });
});
