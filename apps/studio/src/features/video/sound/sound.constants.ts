import type { TonePartial } from '@raillineage/core/videoPage.types';
import type { LineInstrument, SoundRole, SoundVoice, VideoSound } from '~/features/video/sound/sound.types';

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
  A6: 1760,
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
 * The instruments the city's lines play their stations on, in the network's order of lines, round again
 * after the last: each line heard as itself as it grows, all of them on the same melody.
 */
export const LINE_INSTRUMENTS: readonly LineInstrument[] = [
  // A marimba's bar: its fundamental and its fourth harmonic.
  {
    partials: [
      { hz: 1, level: 1 },
      { hz: 4, level: 0.15 },
    ],
    releaseMs: 700,
    octave: 1,
  },
  // A glockenspiel's: its bright overtones, out of tune with the note, ringing on.
  {
    partials: [
      { hz: 1, level: 1 },
      { hz: 2.76, level: 0.25 },
      { hz: 5.4, level: 0.08 },
    ],
    releaseMs: 1100,
    octave: 1,
  },
  // A harp's string plucked, an octave down: its harmonics, soon gone.
  {
    partials: [
      { hz: 1, level: 1 },
      { hz: 2, level: 0.4 },
      { hz: 3, level: 0.18 },
    ],
    releaseMs: 550,
    octave: 0.5,
  },
  // A vibraphone's, an octave down: its fourth harmonic soft, long.
  {
    partials: [
      { hz: 1, level: 1 },
      { hz: 4, level: 0.25 },
      { hz: 10, level: 0.04 },
    ],
    releaseMs: 1400,
    octave: 0.5,
  },
  // A kalimba's tine: its note and a high ping out of tune with it.
  {
    partials: [
      { hz: 1, level: 1 },
      { hz: 5.9, level: 0.18 },
    ],
    releaseMs: 450,
    octave: 1,
  },
  // A soft whistle: all but a pure tone.
  {
    partials: [
      { hz: 1, level: 1 },
      { hz: 2, level: 0.08 },
      { hz: 3, level: 0.04 },
    ],
    releaseMs: 600,
    octave: 1,
  },
];

/**
 * How loud each role is heard, dB, A-weighted, against a sine at 1 kHz at full scale
 * (`SoundCue.loudness`): every change and station alike, a year's tick 9 dB under them, heard but
 * never over them, the chords a little under, and the end card's under those, a quiet close. A sentence is heard on average
 * (`SpokenCue.loudness`), its words' peaks above it: a little under a change's loudest, and over the
 * tones, which the recorder lowers 10 dB while it is said, and the music, held low under a plan (`MUSIC_LEVELS`).
 */
export const LOUDNESS: Record<SoundRole, number> = { event: -13, tick: -22, swell: -18, close: -24, voice: -16 };

/**
 * How loud the music under a video is (`MusicCue`), as a share of its track's own level: half of it
 * through the history, which only its tones play over; a fifth from a plan's start to the end, under
 * the voice that tells it, held there through the plan rather than dipping under each sentence.
 */
export const MUSIC_LEVELS = { history: 0.5, plan: 0.2 } as const;

/** How a sound is heard, as most are: its own tone, never too soon after itself. */
const VOICE = { melodic: false, instrumental: false } as const;

/**
 * How each sound is heard, each as loud as its role (`LOUDNESS`). Each station appearing is a note struck on its line's instrument
 * (`LINE_INSTRUMENTS`), on the melody's next note; a line opening a bass note an octave under, longer,
 * its stations running over it. Something closing for good falls
 * a third; for a spell, a soft low thud; back after it, two notes rising. Stations renamed are two
 * glassy notes, the old name and the new; lines' colours changed a tick, as is a year going by, quieter,
 * and never more than a few a second. The title and a plan rise on a slow chord, major for the
 * history, minor for what is only planned; a panel pops in; the end card rings out, softly, on the chord the
 * history rose on, an octave up.
 */
export const SOUND_VOICES: Record<VideoSound, SoundVoice> = {
  swell: { ...VOICE, tone: { partials: chordOf([NOTE.C3, NOTE.G3, NOTE.C4, NOTE.E4]), attackMs: 2500, releaseMs: 3500 }, role: 'swell', gapMs: 0 },
  planSwell: { ...VOICE, tone: { partials: chordOf([NOTE.A2, NOTE.E3, NOTE.A3, NOTE.C4]), attackMs: 1500, releaseMs: 3000 }, role: 'swell', gapMs: 0 },
  opens: {
    tone: {
      partials: [
        { hz: 0.5, level: 1 },
        { hz: 2, level: 0.2 },
      ],
      attackMs: 4,
      releaseMs: 1400,
    },
    role: 'event',
    gapMs: 110,
    melodic: true,
    instrumental: false,
  },
  // Struck on its line's instrument, which gives its partials and how long it rings.
  station: {
    tone: { partials: [], attackMs: 4, releaseMs: 0 },
    role: 'event',
    gapMs: 110,
    melodic: true,
    instrumental: true,
  },
  closes: {
    ...VOICE,
    tone: {
      partials: [
        { hz: NOTE.G4, toHz: NOTE.E4, level: 1 },
        { hz: NOTE.G4 * 2, toHz: NOTE.E4 * 2, level: 0.25 },
      ],
      attackMs: 10,
      releaseMs: 1000,
    },
    role: 'event',
    gapMs: 150,
  },
  suspends: {
    ...VOICE,
    tone: {
      partials: [
        { hz: NOTE.E3, toHz: NOTE.C3, level: 1 },
        { hz: NOTE.E3 * 2, toHz: NOTE.C3 * 2, level: 0.15 },
      ],
      attackMs: 6,
      releaseMs: 650,
    },
    role: 'event',
    gapMs: 150,
  },
  returnFrom: { ...VOICE, tone: { partials: chordOf([NOTE.E5]), attackMs: 4, releaseMs: 500 }, role: 'event', gapMs: 150 },
  returnTo: { ...VOICE, tone: { partials: chordOf([NOTE.A5]), attackMs: 4, releaseMs: 900 }, role: 'event', gapMs: 150 },
  renameFrom: {
    ...VOICE,
    tone: {
      partials: [
        { hz: NOTE.G5, level: 1 },
        { hz: NOTE.G5 * 2.76, level: 0.2 },
      ],
      attackMs: 3,
      releaseMs: 600,
    },
    role: 'event',
    gapMs: 150,
  },
  renameTo: {
    ...VOICE,
    tone: {
      partials: [
        { hz: NOTE.C6, level: 1 },
        { hz: NOTE.C6 * 2.76, level: 0.2 },
      ],
      attackMs: 3,
      releaseMs: 1000,
    },
    role: 'event',
    gapMs: 150,
  },
  changes: {
    ...VOICE,
    tone: {
      partials: [
        { hz: 1568, level: 1 },
        { hz: 2352, level: 0.3 },
      ],
      attackMs: 2,
      releaseMs: 160,
    },
    role: 'event',
    gapMs: 150,
  },
  year: {
    ...VOICE,
    tone: {
      partials: [
        { hz: NOTE.A6, level: 1 },
        { hz: NOTE.A6 * 2, level: 0.15 },
      ],
      attackMs: 1,
      releaseMs: 50,
    },
    role: 'tick',
    gapMs: 400,
  },
  panel: {
    ...VOICE,
    tone: {
      partials: [
        { hz: NOTE.C6, level: 1 },
        { hz: NOTE.C6 * 2, level: 0.25 },
      ],
      attackMs: 3,
      releaseMs: 300,
    },
    role: 'event',
    gapMs: 0,
  },
  end: { ...VOICE, tone: { partials: chordOf([NOTE.C4, NOTE.E4, NOTE.G4, NOTE.C5]), attackMs: 40, releaseMs: 4500 }, role: 'close', gapMs: 0 },
};

/** How long the second of two notes comes after the first, ms: a change coming back, or stations renamed. */
export const SECOND_NOTE_MS = 180;

/**
 * How a video's sound is played where it is watched (`SoundPlayer`): mixed a stretch at a time
 * (`stretchSeconds`), each put on the audio's clock while what is heard is at least `aheadSeconds` before
 * it, so a slow frame never leaves it silent; and from no sooner than `leadSeconds` after the audio's
 * time, what can still be put on its clock before it is due, so none of it is ever heard late.
 */
export const SOUND_PLAYED = { stretchSeconds: 0.5, aheadSeconds: 1, leadSeconds: 0.05 } as const;
