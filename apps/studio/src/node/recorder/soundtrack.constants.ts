/** The soundtrack's samples a second: video's own rate, the recorder's and the setup page's alike. */
export const SAMPLE_RATE = 48_000;

/** How far a tone has died away when it ends: a thousandth, -60 dB, below hearing under anything else. */
export const TONE_FLOOR = 0.001;

/**
 * The A-weighting of IEC 61672, how a sound meter hears as the ear does: its curve's corners, Hz (where
 * it turns, from low notes quieter, through flat, to the highest quieter again), and how much it lifts a
 * sine at 1 kHz to hear it at its own level, 2 dB.
 */
export const A_WEIGHTING = { lowHz: 20.6, lowMidHz: 107.7, highMidHz: 737.9, highHz: 12_194, atKilohertz: 10 ** (2 / 20) };

/**
 * How the page's tones are lowered while a sentence is said: to a share of themselves, 10 dB under,
 * heard still but under the words; going down over `rampMs` before the words start, and coming back
 * over as long after they end. The music is left at the level the page asks (`MusicCue`).
 */
export const VOICE_DUCK = { gain: 10 ** (-10 / 20), rampMs: 250 };

/** How loud music given is under a page that asks for no level of it (`MusicCue`): about -9 dB, a bed its sounds stand out of. */
export const MUSIC_GAIN = 0.35;

/** How long the music takes to go from one level a page asks for to the next, ms: a change heard as one, never a dip. */
export const MUSIC_RAMP_MS = 1500;

/**
 * How loud the soundtrack, one channel, is in each of the video's two: a share of it, -3 dB, so the two
 * together carry its power, as the MP4 lays it in (`muxArgsOf`) and the setup page plays it.
 */
export const STEREO_SHARE = Math.SQRT1_2;
