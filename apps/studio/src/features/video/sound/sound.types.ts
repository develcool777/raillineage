import type { SoundCue, Tone, TonePartial } from '@raillineage/core/videoPage.types';
import type { LineId } from '@raillineage/parser/network.types';
import type { VideoPlayback } from '~/features/video/video.types';

/**
 * A sound a video makes: a swell as its title rises, and as a plan starts; a change as it starts to
 * draw, by its kind: a line opening, something closing for good (`closes`) or for a spell (`suspends`),
 * and coming back (two notes rising, `returnFrom` then `returnTo`), stations renamed (two notes, their
 * old names and their new, `renameFrom` then `renameTo`), or lines' colours changed; a station
 * appearing; a year going by; a panel coming in; and a chord for its end card.
 */
export type VideoSound =
  | 'swell'
  | 'planSwell'
  | 'opens'
  | 'station'
  | 'closes'
  | 'suspends'
  | 'returnFrom'
  | 'returnTo'
  | 'renameFrom'
  | 'renameTo'
  | 'changes'
  | 'year'
  | 'panel'
  | 'end';

/**
 * How a sound stands in the video, which says how loud it is heard (`LOUDNESS`): a change, a station or a
 * panel, each as loud as the next, whatever its note or its line's instrument (`event`); a year going by,
 * under them (`tick`); the chords the title and a plan rise on (`swell`); the end card's, ringing out
 * softly over a video ending (`close`); a plan's sentences said (`voice`), the tones lowered under them.
 */
export type SoundRole = 'event' | 'tick' | 'swell' | 'close' | 'voice';

/**
 * How a sound is heard: its tone, as loud as its role (`SoundRole`), and the least time since it was
 * last heard, ms, so a fast run of them never blurs into a roar. A note of the melody (`melodic`) has its partials as
 * multiples of the note it plays, which the melody picks; one its line plays (`instrumental`) is played
 * on that line's instrument instead (`LineInstrument`).
 */
export type SoundVoice = { tone: Tone; role: SoundRole; gapMs: number; melodic: boolean; instrumental: boolean };

/**
 * How a line's stations sound, each line its own, so a line growing is heard as itself: the partials of
 * a note struck, as multiples of it, how long it dies away, ms, and the octave it plays the melody in,
 * as a multiple of it.
 */
export type LineInstrument = { partials: TonePartial[]; releaseMs: number; octave: number };

/** A sound a moment of the video makes, and how long after the moment, ms. */
export type TimedSound = { sound: VideoSound; afterMs: number };

/**
 * What the video plays, all its sound is worked out from (`scoreOf`): the cues asked of the recorder
 * (`VideoPageHandle.sounds`), when each sound was last heard, ms since the start, how many notes of the
 * melody have played, the city's lines in order, each playing the instrument in its place
 * (`LINE_INSTRUMENTS`).
 */
export type VideoScore = {
  cues: SoundCue[];
  heardAt: Partial<Record<VideoSound, number>>;
  notesPlayed: number;
  lines: LineId[];
};

/** The audio a video's sound is played on where it is watched: the page's `AudioContext`, as far as its player asks of it (`SoundPlayer`). */
export type SoundAudio = Pick<AudioContext, 'state' | 'currentTime' | 'baseLatency' | 'outputLatency' | 'destination' | 'createBuffer' | 'createBufferSource'>;

/**
 * What a video's sound plays, as its page has it (`SoundPlayer.follow`): its cues and its sentences said, by
 * their words, at the soundtrack's rate, as the recorder mixes them; how long it is, seconds; how it plays,
 * `null` before it starts; and whether it is muted.
 */
export type VideoSoundState = {
  cues: readonly SoundCue[];
  clips: ReadonlyMap<string, Float32Array>;
  seconds: number;
  playback: VideoPlayback | null;
  muted: boolean;
};
