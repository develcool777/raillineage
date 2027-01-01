import { NetworkFacts } from '@raillineage/engine/facts.service';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { asCity, planId } from '@raillineage/parser/testing/ids';
import type { CityVideos } from '@raillineage/parser/video.types';
import { describe, expect, test } from 'vitest';
import { PLAN, projectOf } from '@test/support/composition.utils';
import { videoClipsOf, videoProjectOf } from '~/features/video/composition/clips.utils';
import {
  END_HOLD_MS,
  END_MS,
  FRAMINGS,
  NUMBERS_MS,
  OUTRO_MS,
  PLAN_INTRO_MS,
  SHORT_HISTORY_SECONDS,
  TITLE_MS,
  VIDEO_PLAN_PACE,
  WHOLE_MS,
} from '~/features/video/composition/composition.constants';
import type { VideoClip } from '~/features/video/composition/composition.types';
import { INSIGHTS_STAGGER_MS, INSIGHTS_START_MS } from '~/features/video/insights/insights.constants';
import { MUSIC_LEVELS } from '~/features/video/sound/sound.constants';

/**
 * The part of the video each of its clips is, and the network it shows.
 *
 * @param clips - The clips.
 * @returns "title (built)" and so on, in order.
 */
const namesOf = (clips: readonly VideoClip[]): string[] => clips.map(({ part, network }) => `${part} (${network})`);

/** The tiny network's videos: one of its history alone, and one that ends on its plan saying something over it and over its end card, a name in its words given its sounds. */
const VIDEOS: CityVideos = {
  videos: [
    { id: 'history', plan: null, narration: [], closing: [], thumbnail: { title: null, year: null, hook: null }, youtube: null },
    {
      id: 'extension',
      plan: planId('extension'),
      narration: ['Red runs on.'],
      closing: ['Red gains a station.'],
      thumbnail: { title: null, year: null, hook: null },
      youtube: { titles: ['Test Metro 2070'], description: ['What if?'], tags: [] },
    },
  ],
  pronunciations: { Red: 'ɹˈɛd' },
};

describe('ClipsUtils', () => {
  describe('videoProjectOf', () => {
    test("takes what its address asks, the video it names among the city's, the plan its project names and its words, each name the city gives the sounds of marked for the voice", () => {
      const project = videoProjectOf({ video: 'extension', view: '2d', speed: 1.25 }, VIDEOS, NetworkFacts.create(asCity(tinyNetwork())), 'full');
      expect(project).toMatchObject({
        cut: 'full',
        view: '2d',
        speed: 1.25,
        narration: ['[Red](/ɹˈɛd/) runs on.'],
        closing: ['[Red](/ɹˈɛd/) gains a station.'],
      });
      expect(project.plan?.id).toBe('extension');
    });

    test("takes its project's page on YouTube as it is, but in a Short, which takes none of it, and none for a video with none", () => {
      const facts = NetworkFacts.create(asCity(tinyNetwork()));
      const page = { titles: ['Test Metro 2070'], description: ['What if?'], tags: [] };
      expect(videoProjectOf({ video: 'extension', view: '3d', speed: 2 }, VIDEOS, facts, 'full').youtube).toEqual(page);
      expect(videoProjectOf({ video: 'extension', view: '3d', speed: 2 }, VIDEOS, facts, 'short').youtube).toBeNull();
      expect(videoProjectOf({ video: 'history', view: '3d', speed: 2 }, VIDEOS, facts, 'full').youtube).toBeNull();
    });

    test('plays no plan in a Short, which plays its history alone, nor for a video of its history alone, none, or one the city does not have, and says nothing then', () => {
      const facts = NetworkFacts.create(asCity(tinyNetwork()));
      const silent = { plan: null, narration: [], closing: [] };
      expect(videoProjectOf({ video: 'extension', view: '3d', speed: 2 }, VIDEOS, facts, 'short')).toMatchObject(silent);
      for (const video of ['history', null, 'nowhere']) expect(videoProjectOf({ video, view: '3d', speed: 2 }, VIDEOS, facts, 'full')).toMatchObject(silent);
    });
  });

  describe('videoClipsOf', () => {
    test('makes the whole video on the network as built: its opening, the history, the whole network, its numbers, the end card over them and the outro', () => {
      const clips = videoClipsOf(projectOf('full'));
      expect(namesOf(clips)).toEqual(['title (built)', 'history (built)', 'today (built)', 'numbers (built)', 'end (built)', 'outro (built)']);
      // It opens close in at the network's heart, as asked, and rises to the whole of it, flat, as the title shows.
      expect(clips[0]?.shots).toEqual([
        { framing: FRAMINGS.closeUp, shows: { holdsMs: 0, afterWordsMs: null } },
        { framing: FRAMINGS.opening, shows: { holdsMs: TITLE_MS, afterWordsMs: null } },
      ]);
      expect(clips.slice(1).map(clip => clip.shots)).toEqual([
        [{ framing: FRAMINGS.playing, shows: { plays: 1, fits: null, captions: true } }],
        [{ framing: FRAMINGS.whole, shows: { holdsMs: WHOLE_MS, afterWordsMs: null } }],
        [{ framing: FRAMINGS.insights, shows: { holdsMs: NUMBERS_MS, afterWordsMs: null } }],
        [{ framing: FRAMINGS.insights, shows: { holdsMs: END_MS, afterWordsMs: null } }],
        [{ framing: FRAMINGS.whole, shows: { holdsMs: OUTRO_MS, afterWordsMs: null } }],
      ]);
      // The end card comes in over the panels, which stay round it; the outro is the map dimmed, nothing over it.
      expect(clips.map(clip => clip.pieces.shows)).toEqual([
        ['totals'],
        ['minimap', 'date', 'totals'],
        ['date', 'totals'],
        ['date', 'panels'],
        ['date', 'panels', 'end'],
        ['dim'],
      ]);
      expect(clips.map(clip => clip.pieces.own)).toEqual([[{ piece: 'title', forMs: TITLE_MS }], [], [], [], [], []]);
      expect(clips.flatMap(clip => clip.says)).toEqual([]);
    });

    test('sounds a chord as its title rises, the music coming in at the history level, each panel as it comes in, and the end card as it does', () => {
      const clips = videoClipsOf(projectOf('full'));
      expect(clips.map(clip => clip.sounds)).toEqual([
        [{ sound: 'swell', afterMs: 0, after: 'start' }],
        [],
        [],
        [0, 1, 2, 3].map(place => ({ sound: 'panel', afterMs: INSIGHTS_START_MS + place * INSIGHTS_STAGGER_MS, after: 'start' })),
        [{ sound: 'end', afterMs: 0, after: 'start' }],
        [],
      ]);
      expect(clips.map(clip => clip.music)).toEqual([MUSIC_LEVELS.history, null, null, null, null, null]);
    });

    test('goes on past its numbers with a plan: played faster, its words said over it, its finale and its end card holding for its closing; it opens on it built, and ends on it', () => {
      const clips = videoClipsOf(projectOf('full', { plan: PLAN, narration: ['Red runs on.'], closing: ['Red gains a station.'] }));
      expect(namesOf(clips)).toEqual([
        'title (planned)',
        'history (built)',
        'today (built)',
        'numbers (built)',
        'plan (planned)',
        'finale (planned)',
        'end (planned)',
        'outro (planned)',
      ]);
      const [plan, finale, end, outro] = clips.slice(4);
      expect(plan).toMatchObject({
        shots: [{ framing: FRAMINGS.playing, shows: { plays: VIDEO_PLAN_PACE, fits: 'words', captions: true } }],
        pieces: { shows: ['minimap', 'date', 'totals'], own: [{ piece: 'planIntro', forMs: PLAN_INTRO_MS }] },
        sounds: [{ sound: 'planSwell', afterMs: 0, after: 'start' }],
        music: MUSIC_LEVELS.plan,
        says: ['Red runs on.'],
      });
      // The plan's end card says what the date card does, which goes, and rings out once its closing is said.
      expect(end).toMatchObject({
        shots: [{ framing: FRAMINGS.finale, shows: { holdsMs: END_MS, afterWordsMs: END_HOLD_MS } }],
        pieces: { shows: ['totals', 'planEnd'] },
        sounds: [{ sound: 'end', afterMs: 0, after: 'words' }],
        says: ['Red gains a station.'],
      });
      // Framed alike from the finale on, the camera rising to it once.
      expect([finale, end, outro].map(clip => clip?.shots[0].framing)).toEqual([FRAMINGS.finale, FRAMINGS.finale, FRAMINGS.finale]);
      expect(outro?.pieces.shows).toEqual(['dim']);
      // Nothing of its own over the map but its title and the plan's name.
      expect(clips.map(clip => clip.pieces.own)).toEqual([
        [{ piece: 'title', forMs: TITLE_MS }],
        [],
        [],
        [],
        [{ piece: 'planIntro', forMs: PLAN_INTRO_MS }],
        [],
        [],
        [],
      ]);
      expect(MUSIC_LEVELS.plan).toBeLessThan(MUSIC_LEVELS.history);
    });

    test('makes a Short its opening, its history as fast as fits it in its tall frame, uncaptioned, and its end card: no numbers, no plan, no outro', () => {
      const clips = videoClipsOf(projectOf('short'));
      expect(namesOf(clips)).toEqual(['title (built)', 'history (built)', 'end (built)']);
      expect(clips.map(clip => clip.shots.map(shot => shot.framing))).toEqual([
        [FRAMINGS.closeUp, FRAMINGS.timelapse],
        [FRAMINGS.timelapse],
        [FRAMINGS.timelapse],
      ]);
      expect(clips[1]?.shots[0].shows).toEqual({ plays: 1, fits: { within: SHORT_HISTORY_SECONDS }, captions: false });
      // No minimap, its whole network in view; the date stays to its end, over its end card.
      expect(clips.map(clip => clip.pieces.shows)).toEqual([['totals'], ['date', 'totals'], ['date', 'end']]);
      expect(clips.map(clip => clip.pieces.own)).toEqual([[{ piece: 'title', forMs: TITLE_MS }], [], []]);
    });
  });
});
