import type { Tone } from '@raillineage/core/videoPage.types';
import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type { ChangeInfo, StepKind } from '@raillineage/engine/facts.types';
import type { Film } from '@raillineage/map/film.service';
import type { LineId } from '@raillineage/parser/network.types';
import { required } from '@raillineage/utils/required.utils';
import type { PlacedClip } from '~/features/video/composition/composition.types';
import { LINE_INSTRUMENTS, LOUDNESS, MELODY, SECOND_NOTE_MS, SOUND_VOICES } from '~/features/video/sound/sound.constants';
import type { LineInstrument, TimedSound, VideoScore, VideoSound } from '~/features/video/sound/sound.types';
import { spokenSpanOf } from '~/features/video/voice/voice.utils';

/**
 * The sounds a change makes as it starts to draw, by its kind: a line opening; something closing, for
 * good or for a spell; coming back after one, two notes rising; stations renamed, two notes, the old
 * name and the new; lines' colours changed. A station added on a line makes none of its own: it sounds
 * as it appears (`stationsSound`).
 *
 * @param kind - The change's kind.
 * @returns Its sounds, each with how long after it starts to draw.
 */
export const stepSoundsOf = (kind: StepKind): TimedSound[] => {
  switch (kind) {
    case 'open': {
      return [{ sound: 'opens', afterMs: 0 }];
    }
    case 'resume':
    case 'stationResume': {
      return [
        { sound: 'returnFrom', afterMs: 0 },
        { sound: 'returnTo', afterMs: SECOND_NOTE_MS },
      ];
    }
    case 'infill': {
      return [];
    }
    case 'close':
    case 'stationClose': {
      return [{ sound: 'closes', afterMs: 0 }];
    }
    case 'suspend':
    case 'stationSuspend': {
      return [{ sound: 'suspends', afterMs: 0 }];
    }
    case 'rename': {
      return [
        { sound: 'renameFrom', afterMs: 0 },
        { sound: 'renameTo', afterMs: SECOND_NOTE_MS },
      ];
    }
    case 'identity': {
      return [{ sound: 'changes', afterMs: 0 }];
    }
  }
};

/**
 * Whether a change's stations sound as they appear: those of a line opening, or back after a spell, or
 * of a station added. A station back after a spell has its return's two notes instead.
 *
 * @param kind - The change's kind.
 * @returns Whether they do.
 */
export const stationsSound = (kind: StepKind): boolean => {
  switch (kind) {
    case 'open':
    case 'resume':
    case 'infill': {
      return true;
    }
    case 'stationResume':
    case 'close':
    case 'suspend':
    case 'stationClose':
    case 'stationSuspend':
    case 'rename':
    case 'identity': {
      return false;
    }
  }
};

/**
 * The instrument a line plays its stations on: the one in its place among the city's lines, round
 * again after the last (`LINE_INSTRUMENTS`); the first for a line not among them.
 *
 * @param line - The line.
 * @param lines - The city's lines, in order.
 * @returns Its instrument.
 */
export const instrumentOf = (line: LineId | null, lines: readonly LineId[]): LineInstrument => {
  const place = line === null ? 0 : Math.max(0, lines.indexOf(line));
  return LINE_INSTRUMENTS[place % LINE_INSTRUMENTS.length] ?? { partials: [], releaseMs: 0, octave: 1 };
};

/**
 * A sound's tone: its own; or, for a note of the melody, its partials played on the melody's note, the
 * one after as many as have played, round again after its last; struck, if its line plays it, on the
 * line's instrument, in its octave.
 *
 * @param sound - The sound.
 * @param played - How many notes of the melody have played before it.
 * @param instrument - The instrument its line plays.
 * @returns The tone.
 */
export const toneOf = (sound: VideoSound, played: number, instrument: LineInstrument): Tone => {
  const { tone, melodic, instrumental } = SOUND_VOICES[sound];
  if (!melodic) return tone;
  const struck = instrumental ? { ...tone, partials: instrument.partials, releaseMs: instrument.releaseMs } : tone;
  const note = (MELODY[played % MELODY.length] ?? 0) * (instrumental ? instrument.octave : 1);
  return {
    ...struck,
    partials: struck.partials.map(partial => ({ ...partial, hz: partial.hz * note, ...(partial.toHz !== undefined && { toHz: partial.toHz * note }) })),
  };
};

/**
 * A score with nothing played yet, for a city's video.
 *
 * @param lines - The city's lines, in order: each plays the instrument in its place.
 * @returns The score.
 */
export const emptyScore = (lines: readonly LineId[]): VideoScore => ({ cues: [], heardAt: {}, notesPlayed: 0, lines: [...lines] });

/**
 * The score with a sentence said at a time, in the videos' voice, as loud as a voice is heard
 * (`LOUDNESS.voice`): asked of the recorder, which says it.
 *
 * @param score - The score.
 * @param says - The sentence.
 * @param atMs - When, ms since the video started.
 * @returns The score after.
 */
export const saidIn = (score: VideoScore, says: string, atMs: number): VideoScore => ({
  ...score,
  cues: [...score.cues, { atMs, says, loudness: LOUDNESS.voice }],
});

/**
 * The score with the music under the video at a level from a time (`VideoClip.music`): asked of the
 * recorder, which lays any music it is given under the video so.
 *
 * @param score - The score.
 * @param music - The share of the music's own level heard, 0 to 1.
 * @param atMs - When, ms since the video started.
 * @returns The score after.
 */
export const musicIn = (score: VideoScore, music: number, atMs: number): VideoScore => ({
  ...score,
  cues: [...score.cues, { atMs, music }],
});

/**
 * The score with a sound heard at a time: its tone asked of the recorder, as loud as its role, unless it was
 * heard too lately (`SoundVoice.gapMs`), so a fast run of changes or years never blurs into a roar. A
 * note of the melody moves it on; one its line plays is struck on its instrument (`instrumentOf`).
 *
 * @param score - The score.
 * @param sound - The sound.
 * @param atMs - When, ms since the video started.
 * @param line - The line it is for: the change's.
 * @returns The score after.
 */
export const heardIn = (score: VideoScore, sound: VideoSound, atMs: number, line: LineId | null): VideoScore => {
  const { gapMs, role, melodic } = SOUND_VOICES[sound];
  const lastMs = score.heardAt[sound];
  if (lastMs !== undefined && atMs - lastMs < gapMs) return score;
  return {
    ...score,
    cues: [...score.cues, { atMs, tone: toneOf(sound, score.notesPlayed, instrumentOf(line, score.lines)), loudness: LOUDNESS[role] }],
    heardAt: { ...score.heardAt, [sound]: atMs },
    notesPlayed: score.notesPlayed + (melodic ? 1 : 0),
  };
};

/** A cue of a video's score at its time, and what it makes of the score as it comes (`heardIn`, `saidIn`, `musicIn`). */
type ScoredCue = { atMs: number; play: (score: VideoScore) => VideoScore };

/**
 * A sound heard at a time, as a score takes it in.
 *
 * @param sound - The sound.
 * @param atMs - When, ms since the video started.
 * @param line - The line it is for; `null` for none.
 * @returns The cue.
 */
const heardAt = (sound: VideoSound, atMs: number, line: LineId | null): ScoredCue => ({ atMs, play: score => heardIn(score, sound, atMs, line) });

/**
 * What each clip of a video plays from its start, where its film places it: its sounds, each some time after
 * its start or after its words (`ClipSound`), so an end card's chord rings once what is said over it is done,
 * never under the words; the music's level from it, if it sets one; and its words, each sentence as it says it.
 *
 * @param clips - The video's clips, placed.
 * @returns The cues, clip by clip.
 */
const clipsPlayed = (clips: readonly PlacedClip[]): ScoredCue[] =>
  clips.flatMap(({ start, sounds, music, said }) => {
    const fromMs = start * 1000;
    const wordsMs = spokenSpanOf(said)?.toMs ?? 0;
    return [
      ...sounds.map(({ sound, afterMs, after }) => heardAt(sound, fromMs + (after === 'words' ? wordsMs : 0) + afterMs, null)),
      ...(music === null ? [] : [{ atMs: fromMs, play: (score: VideoScore) => musicIn(score, music, fromMs) }]),
      ...said.said.map(({ says, atSeconds }) => {
        const atMs = fromMs + atSeconds * 1000;
        return { atMs, play: (score: VideoScore) => saidIn(score, says, atMs) };
      }),
    ];
  });

/**
 * What a video's plays sound on its film: a tick as each year goes by (`Film.years`); each change's sounds as
 * it starts to draw, on its line (`stepSoundsOf`); and a note as each of its stations comes on, a line
 * opening's or one added (`stationsSound`).
 *
 * @param film - The video's film.
 * @returns The cues: the years', then each change's, its stations after it.
 */
const playsPlayed = (film: Film): ScoredCue[] => {
  const cues = film.years.map(year => heardAt('year', year * 1000, null));
  // Each network's changes, listed once.
  const changes = new Map<NetworkFacts, readonly ChangeInfo[]>();
  for (const { facts, index, drawStart, arrivals } of film.steps) {
    const listed = changes.get(facts) ?? facts.changes();
    changes.set(facts, listed);
    const { kind, line } = required(listed[index], `change ${index}`);
    for (const { sound, afterMs } of stepSoundsOf(kind)) cues.push(heardAt(sound, drawStart * 1000 + afterMs, line));
    for (const arrival of stationsSound(kind) ? arrivals : []) cues.push(heardAt('station', arrival * 1000, line));
  }
  return cues;
};

/**
 * A video's whole score, each cue at its time on its film: what each clip plays from its start
 * (`clipsPlayed`) and what its plays sound (`playsPlayed`), heard in time order, a clip's cues before a
 * play's at the same moment, a year before a change and a change before its stations, so the melody moves
 * on note by note, and a sound heard too lately is not heard (`heardIn`): stations coming at once are one note.
 *
 * @param clips - The video's clips, where its film places them.
 * @param film - The video's film.
 * @param lines - The city's lines, in order: each plays the instrument in its place.
 * @returns The score.
 */
export const scoreOf = (clips: readonly PlacedClip[], film: Film, lines: readonly LineId[]): VideoScore => {
  const cues = [...clipsPlayed(clips), ...playsPlayed(film)].toSorted((one, other) => one.atMs - other.atMs);
  let score = emptyScore(lines);
  for (const cue of cues) score = cue.play(score);
  return score;
};
