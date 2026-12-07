import type { TonePartial } from '@raillineage/video/videoPage.types';
import type { SoundVoice, VideoSound } from '~/features/video/sound/sound.types';

/** The notes the video plays, Hz: C major's, on its pentatonic scale, which no two notes of clash on. */
const NOTE = {
  A2: 110,
  C3: 130.81,
  E3: 164.81,
  G3: 196,
  A3: 220,
  C4: 261.63,
  E4: 329.63,
  G4: 392,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  G5: 783.99,
  A5: 880,
  C6: 1046.5,
};

/**
 * A chord as a soft keyboard sounds it: each note with its octave and its twelfth, quieter up the
 * series, so it is round rather than a test tone's.
 *
 * @param notes - Its notes, Hz.
 * @returns Its partials.
 */
const chordOf = (notes: number[]): TonePartial[] =>
  notes.flatMap(note => [
    { hz: note, level: 1 / notes.length },
    { hz: note * 2, level: 0.3 / notes.length },
    { hz: note * 3, level: 0.1 / notes.length },
  ]);

/**
 * The notes a line opening and each station appearing play, one each in turn, round again after the
 * last: a phrase on the pentatonic scale, so the network grows to a tune.
 */
export const MELODY: readonly number[] = [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.A5, NOTE.G5, NOTE.E5, NOTE.D5, NOTE.G5, NOTE.C6, NOTE.A5, NOTE.G5, NOTE.E5];

/**
 * How each sound is heard. Each station appearing is a bar struck, a marimba's (its fundamental and
 * fourth harmonic), on the melody's next note; a line opening the same an octave under, longer, a bass
 * note its stations run over. Something
 * closing falls a third; a name or a colour changed is a tick, as is a year going by, quieter. The
 * title and a plan rise on a slow chord, major for the history, minor for what is only planned; a
 * panel pops in; the end card rings out on the chord the history rose on, an octave up.
 */
export const SOUND_VOICES: Record<VideoSound, SoundVoice> = {
  swell: { tone: { partials: chordOf([NOTE.C3, NOTE.G3, NOTE.C4, NOTE.E4]), attackMs: 2500, releaseMs: 3500 }, gain: 0.5, gapMs: 0, melodic: false },
  planSwell: { tone: { partials: chordOf([NOTE.A2, NOTE.E3, NOTE.A3, NOTE.C4]), attackMs: 1500, releaseMs: 3000 }, gain: 0.5, gapMs: 0, melodic: false },
  opens: {
    tone: {
      partials: [
        { hz: 0.5, level: 1 },
        { hz: 2, level: 0.2 },
      ],
      attackMs: 4,
      releaseMs: 1400,
    },
    gain: 0.45,
    gapMs: 110,
    melodic: true,
  },
  station: {
    tone: {
      partials: [
        { hz: 1, level: 1 },
        { hz: 4, level: 0.15 },
      ],
      attackMs: 4,
      releaseMs: 700,
    },
    gain: 0.27,
    gapMs: 110,
    melodic: true,
  },
  closes: {
    tone: {
      partials: [
        { hz: NOTE.G4, toHz: NOTE.E4, level: 1 },
        { hz: NOTE.G4 * 2, toHz: NOTE.E4 * 2, level: 0.25 },
      ],
      attackMs: 10,
      releaseMs: 1000,
    },
    gain: 0.33,
    gapMs: 150,
    melodic: false,
  },
  changes: {
    tone: {
      partials: [
        { hz: 1568, level: 1 },
        { hz: 2352, level: 0.3 },
      ],
      attackMs: 2,
      releaseMs: 160,
    },
    gain: 0.12,
    gapMs: 150,
    melodic: false,
  },
  year: {
    tone: {
      partials: [
        { hz: 2637, level: 1 },
        { hz: 5274, level: 0.2 },
      ],
      attackMs: 1,
      releaseMs: 35,
    },
    gain: 0.06,
    gapMs: 90,
    melodic: false,
  },
  panel: {
    tone: {
      partials: [
        { hz: NOTE.C6, level: 1 },
        { hz: NOTE.C6 * 2, level: 0.25 },
      ],
      attackMs: 3,
      releaseMs: 300,
    },
    gain: 0.18,
    gapMs: 0,
    melodic: false,
  },
  end: { tone: { partials: chordOf([NOTE.C4, NOTE.E4, NOTE.G4, NOTE.C5]), attackMs: 40, releaseMs: 4500 }, gain: 0.45, gapMs: 0, melodic: false },
};
