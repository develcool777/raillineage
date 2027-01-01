import { fileURLToPath } from 'node:url';

/** The studio's own folder, whatever folder a command is run from: what its Node side keeps, it keeps here. */
const STUDIO_FOLDER = fileURLToPath(new URL('../../../', import.meta.url));

/** What the Node side keeps between runs, in the studio's `.cache/`: Chrome's profile, the voice's model and its sentences, a recording's status and log. */
export const CACHE_FOLDER = `${STUDIO_FOLDER}.cache`;

/**
 * Chrome's own profile for recording, in the studio's `.cache/`: its cache keeps the map's tiles
 * between recordings (served to be kept a day), so a city recorded again fetches none it has.
 */
export const BROWSER_PROFILE = `${CACHE_FOLDER}/chrome`;

/** Where a video goes: `videos/<city>.mp4` where the command names no file, `videos/<name>` where it names one bare. */
export const VIDEOS_FOLDER = `${STUDIO_FOLDER}videos`;

/** The command itself, for what starts it as its own process (the video page's Record button): run by Node. */
export const RECORDER_COMMAND = fileURLToPath(new URL('cli.ts', import.meta.url));

/** Where the video page's recording writes how far it has got (`--status`), in the studio's `.cache/`. */
export const STATUS_FILE = `${CACHE_FOLDER}/recording.json`;

/** Where the video page's recording says what it says as it goes, for when one fails: in the studio's `.cache/`. */
export const LOG_FILE = `${CACHE_FOLDER}/recording.log`;

/** Virtual seconds the page runs before playback starts: its map drawn, the camera settled. */
export const WARM_UP_SECONDS = 2;

/** Real milliseconds between looks at whether a frame is drawn. */
export const DRAWN_POLL_MS = 16;

/** The longest one frame waits to be drawn, real milliseconds: a tile that never comes is drawn without. */
export const DRAWN_TIMEOUT_MS = 15_000;

/** How long the page may take to open, real milliseconds. */
export const OPEN_TIMEOUT_MS = 60_000;

/** Where ffmpeg is installed, looked for in this order: Homebrew's, on Apple silicon and on Intel; the system's. */
export const FFMPEG_LOCATIONS = ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/usr/bin/ffmpeg'];

/** A frame's JPEG quality: high enough that the encoder, not the frame, decides what is lost. */
export const FRAME_QUALITY = 95;

/** The soundtrack's samples a second: video's own rate. */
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

/** How long music given takes to come in at the start, and to go at the end, seconds. */
export const MUSIC_FADE_SECONDS = { in: 2, out: 4 };
