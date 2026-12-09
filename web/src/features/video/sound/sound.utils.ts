import type { StepKind } from '@raillineage/network/facts.types';
import type { SoundCue, Tone } from '@raillineage/video/videoPage.types';
import { INSIGHTS_PLACES, INSIGHTS_START_MS, INSIGHTS_STAGGER_MS } from '~/features/video/insights/insights.constants';
import { MELODY, SOUND_VOICES } from '~/features/video/sound/sound.constants';
import type { TimedSound, VideoSound } from '~/features/video/sound/sound.types';
import type { VideoScene } from '~/features/video/video.types';

/**
 * The sound a change makes as it starts to draw, by its kind: a line opening, or back after a spell,
 * something closing, for good or for a spell, or a name or colour changed. A station added on a line,
 * or back on it, makes none of its own: its station sounds as it appears (`stationsSound`).
 *
 * @param kind - The change's kind.
 * @returns Its sound, or `null` for none.
 */
export const stepSoundOf = (kind: StepKind): VideoSound | null => {
  switch (kind) {
    case 'open':
    case 'resume': {
      return 'opens';
    }
    case 'infill':
    case 'stationResume': {
      return null;
    }
    case 'close':
    case 'suspend':
    case 'stationClose':
    case 'stationSuspend': {
      return 'closes';
    }
    case 'rename':
    case 'identity': {
      return 'changes';
    }
  }
};

/**
 * Whether a change's stations sound as they appear: those of a line opening, or back after a spell, or
 * of a station added, or back.
 *
 * @param kind - The change's kind.
 * @returns Whether they do.
 */
export const stationsSound = (kind: StepKind): boolean => {
  switch (kind) {
    case 'open':
    case 'resume':
    case 'infill':
    case 'stationResume': {
      return true;
    }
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
 * The sounds a scene makes as it starts: the title's swell as the camera rises, a plan's as it starts
 * to play, each panel's as it comes in (`INSIGHTS_PLACES`), and the end card's chord. The history and
 * the plan make theirs as they play, change by change.
 *
 * @param scene - The scene starting.
 * @returns Its sounds, each with how long after the start.
 */
export const sceneSoundsOf = (scene: VideoScene): TimedSound[] => {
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
      return [{ sound: 'end', afterMs: 0 }];
    }
    case 'loading':
    case 'ready':
    case 'history':
    case 'overview':
    case 'done': {
      return [];
    }
  }
};

/**
 * A sound's tone: its own, or, for a note of the melody, its partials played on the melody's note, the
 * one after as many as have played, round again after its last.
 *
 * @param sound - The sound.
 * @param played - How many notes of the melody have played before it.
 * @returns The tone.
 */
export const toneOf = (sound: VideoSound, played: number): Tone => {
  const { tone, melodic } = SOUND_VOICES[sound];
  if (!melodic) return tone;
  const note = MELODY[played % MELODY.length] ?? 0;
  return {
    ...tone,
    partials: tone.partials.map(partial => ({ ...partial, hz: partial.hz * note, ...(partial.toHz !== undefined && { toHz: partial.toHz * note }) })),
  };
};

/**
 * Whether a sound is heard at a time: not again until its gap since it was last (`SoundVoice.gapMs`), so
 * a fast run of changes or years never blurs into a roar.
 *
 * @param sound - The sound.
 * @param atMs - When, ms since the video started.
 * @param lastMs - When it was last heard, or `undefined` for never.
 * @returns Whether it is.
 */
export const soundHeard = (sound: VideoSound, atMs: number, lastMs: number | undefined): boolean =>
  lastMs === undefined || atMs - lastMs >= SOUND_VOICES[sound].gapMs;

/**
 * A sound as the recorder is asked for it (`VideoPageHandle.sounds`): its tone, at its gain, from a time.
 *
 * @param sound - The sound.
 * @param atMs - When, ms since the video started.
 * @param played - How many notes of the melody have played before it.
 * @returns The cue.
 */
export const soundCueOf = (sound: VideoSound, atMs: number, played: number): SoundCue => ({
  atMs,
  tone: toneOf(sound, played),
  gain: SOUND_VOICES[sound].gain,
});
