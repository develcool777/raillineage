import type { Tone } from '@raillineage/core/videoPage.types';
import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type { ChangeInfo, StepKind } from '@raillineage/engine/facts.types';
import type { Film } from '@raillineage/map/film.service';
import type { LineId } from '@raillineage/parser/network.types';
import { required } from '@raillineage/utils/required.utils';
import { INSIGHTS_PLACES, INSIGHTS_START_MS, INSIGHTS_STAGGER_MS } from '~/features/video/insights/insights.constants';
import { LINE_INSTRUMENTS, LOUDNESS, MELODY, MUSIC_LEVELS, SECOND_NOTE_MS, SOUND_VOICES } from '~/features/video/sound/sound.constants';
import type { LineInstrument, TimedSound, VideoScore, VideoSound } from '~/features/video/sound/sound.types';
import type { VideoBeat, VideoSaid, VideoScene } from '~/features/video/video.types';
import type { Narration } from '~/features/video/voice/voice.types';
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
 * How loud the music is from a scene's start (`MUSIC_LEVELS`): the history's level as the title rises,
 * the plan's as a plan starts, held from there to the end; any other scene leaves it as it was.
 *
 * @param scene - The scene starting.
 * @returns The music's level from it; `null` for as it was.
 */
export const sceneMusicOf = (scene: VideoScene): number | null => {
  switch (scene) {
    case 'title': {
      return MUSIC_LEVELS.history;
    }
    case 'plan': {
      return MUSIC_LEVELS.plan;
    }
    case 'loading':
    case 'ready':
    case 'history':
    case 'insights':
    case 'overview':
    case 'end':
    case 'outro':
    case 'done': {
      return null;
    }
  }
};

/**
 * The sounds a scene makes as it starts: the title's swell as the camera rises, a plan's as it starts
 * to play, each panel's as it comes in (`INSIGHTS_PLACES`), and the end card's chord, as it comes in, or
 * once the closing said over it is done, as its figures land, never under the words. The history and
 * the plan make theirs as they play, change by change.
 *
 * @param scene - The scene starting.
 * @param closing - What the video says over its end card: nothing, unless it ends on a plan with a closing.
 * @returns Its sounds, each with how long after the start.
 */
export const sceneSoundsOf = (scene: VideoScene, closing: Narration): TimedSound[] => {
  switch (scene) {
    case 'title': {
      return [{ sound: 'swell', afterMs: 0 }];
    }
    case 'plan': {
      return [{ sound: 'planSwell', afterMs: 0 }];
    }
    case 'insights': {
      return Object.values(INSIGHTS_PLACES).map(place => ({ sound: 'panel', afterMs: INSIGHTS_START_MS + place * INSIGHTS_STAGGER_MS }));
    }
    case 'end': {
      return [{ sound: 'end', afterMs: spokenSpanOf(closing)?.toMs ?? 0 }];
    }
    case 'loading':
    case 'ready':
    case 'history':
    case 'overview':
    case 'outro':
    case 'done': {
      return [];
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
 * The score with the music under the video at a level from a time (`sceneMusicOf`): asked of the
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

/**
 * What a video says over a scene: its plan's narration over the plan, its closing over the end card.
 *
 * @param scene - The scene.
 * @param said - What the video says.
 * @returns The words; none over any other scene.
 */
const saidOver = (scene: VideoScene, said: VideoSaid): Narration['said'] => {
  if (scene === 'plan') return said.narration.said;
  return scene === 'end' ? said.closing.said : [];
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
 * What each scene of a video plays from its start on its film: its sounds, the music's level and the words
 * said over it (`sceneSoundsOf`, `sceneMusicOf`, `saidOver`).
 *
 * @param film - The video's film.
 * @param script - Its beats, one a shot.
 * @param said - What it says over its plan and over its end card.
 * @returns The cues, scene by scene.
 */
const scenesPlayed = (film: Film, script: readonly VideoBeat[], said: VideoSaid): ScoredCue[] =>
  script.flatMap(({ scene }, place) => {
    const fromMs = film.startOf(place) * 1000;
    const music = sceneMusicOf(scene);
    return [
      ...sceneSoundsOf(scene, said.closing).map(({ sound, afterMs }) => heardAt(sound, fromMs + afterMs, null)),
      ...(music === null ? [] : [{ atMs: fromMs, play: (score: VideoScore) => musicIn(score, music, fromMs) }]),
      ...saidOver(scene, said).map(({ says, atSeconds }) => {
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
 * A video's whole score, each cue at its time on its film: what each scene plays from its start
 * (`scenesPlayed`) and what its plays sound (`playsPlayed`), heard in time order, a year before a change at
 * the same moment and a change before its stations, so the melody moves on note by note, and a sound heard
 * too lately is not heard (`heardIn`): stations coming at once are one note.
 *
 * @param film - The video's film.
 * @param script - Its beats, one a shot.
 * @param said - What it says over its plan and over its end card.
 * @param lines - The city's lines, in order: each plays the instrument in its place.
 * @returns The score.
 */
export const scoreOf = (film: Film, script: readonly VideoBeat[], said: VideoSaid, lines: readonly LineId[]): VideoScore => {
  const cues = [...scenesPlayed(film, script, said), ...playsPlayed(film)].toSorted((one, other) => one.atMs - other.atMs);
  let score = emptyScore(lines);
  for (const cue of cues) score = cue.play(score);
  return score;
};
