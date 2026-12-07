import type { Tone } from '@raillineage/video/videoPage.types';

/**
 * A sound a video makes: a swell as its title rises, and as a plan starts; a change as it starts to
 * draw, by its kind, a line opening, something closing, or a name or colour changed; a station
 * appearing; a year going by; a panel coming in; and a chord for its end card.
 */
export type VideoSound = 'swell' | 'planSwell' | 'opens' | 'station' | 'closes' | 'changes' | 'year' | 'panel' | 'end';

/**
 * How a sound is heard: its tone, at a gain, 0 to 1, and the least time since it was last heard, ms, so
 * a fast run of them never blurs into a roar. A note of the melody (`melodic`) has its partials as
 * multiples of the note it plays, which the melody picks.
 */
export type SoundVoice = { tone: Tone; gain: number; gapMs: number; melodic: boolean };

/** A sound a moment of the video makes, and how long after the moment, ms. */
export type TimedSound = { sound: VideoSound; afterMs: number };
