import { describe, expect, test } from 'vitest';
import { INSIGHTS_START_MS, INSIGHTS_STAGGER_MS } from '~/features/video/insights/insights.constants';
import { MELODY, SOUND_VOICES } from '~/features/video/sound/sound.constants';
import { sceneSoundsOf, soundCueOf, soundHeard, stationsSound, stepSoundOf, toneOf } from '~/features/video/sound/sound.utils';

describe('SoundUtils', () => {
  describe('stepSoundOf', () => {
    test('sounds a change by its kind: opening, closing, or a name or colour changed; a station added only by its station', () => {
      const kinds = ['open', 'resume', 'infill', 'stationResume', 'close', 'suspend', 'stationClose', 'stationSuspend', 'rename', 'identity'] as const;
      expect(kinds.map(stepSoundOf)).toEqual(['opens', 'opens', null, null, 'closes', 'closes', 'closes', 'closes', 'changes', 'changes']);
    });
  });

  describe('stationsSound', () => {
    test("sounds the stations of a line opening or a station added, or back after a spell, as they appear, and no other change's", () => {
      const kinds = ['open', 'resume', 'infill', 'stationResume', 'close', 'suspend', 'stationClose', 'stationSuspend', 'rename', 'identity'] as const;
      expect(kinds.map(stationsSound)).toEqual([true, true, true, true, false, false, false, false, false, false]);
    });
  });

  describe('sceneSoundsOf', () => {
    test('swells as the title rises and as a plan starts, rings out on the end card, and leaves the history to its changes', () => {
      expect(sceneSoundsOf('title')).toEqual([{ sound: 'swell', afterMs: 0 }]);
      expect(sceneSoundsOf('plan')).toEqual([{ sound: 'planSwell', afterMs: 0 }]);
      expect(sceneSoundsOf('end')).toEqual([{ sound: 'end', afterMs: 0 }]);
      for (const scene of ['loading', 'ready', 'history', 'overview', 'done'] as const) expect(sceneSoundsOf(scene)).toEqual([]);
    });

    test('pops each panel in as it comes, one after another', () => {
      expect(sceneSoundsOf('insights').map(({ afterMs }) => afterMs)).toEqual([0, 1, 2, 3].map(place => INSIGHTS_START_MS + place * INSIGHTS_STAGGER_MS));
    });
  });

  describe('toneOf', () => {
    test("plays a melody's sound on its next note, round again after its last", () => {
      expect(toneOf('station', 0).partials[0]?.hz).toBe(MELODY[0]);
      expect(toneOf('station', 1).partials[0]?.hz).toBe(MELODY[1]);
      expect(toneOf('station', MELODY.length).partials[0]?.hz).toBe(MELODY[0]);
      // Its overtones on the same note; a line opening an octave under it.
      expect(toneOf('station', 2).partials[1]?.hz).toBe(4 * (MELODY[2] ?? 0));
      expect(toneOf('opens', 2).partials[0]?.hz).toBe((MELODY[2] ?? 0) / 2);
    });

    test('plays any other sound as it is', () => {
      expect(toneOf('closes', 5)).toBe(SOUND_VOICES.closes.tone);
    });
  });

  describe('soundHeard', () => {
    test('hears a sound the first time, and again only after its gap', () => {
      const gap = SOUND_VOICES.year.gapMs;
      expect(soundHeard('year', 500, undefined)).toBe(true);
      expect(soundHeard('year', 500 + gap - 1, 500)).toBe(false);
      expect(soundHeard('year', 500 + gap, 500)).toBe(true);
    });
  });

  describe('soundCueOf', () => {
    test('asks for its tone at its gain, from its time', () => {
      expect(soundCueOf('opens', 1200, 3)).toEqual({ atMs: 1200, tone: toneOf('opens', 3), gain: SOUND_VOICES.opens.gain });
    });
  });
});
