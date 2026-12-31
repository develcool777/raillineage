import { basename, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { BrowserType } from 'playwright-core';
import { FFMPEG_LOCATIONS, MUSIC_FADE_SECONDS, VIDEOS_FOLDER } from './recorder.constants.ts';
import type { DrawnScope, RecordedPageKind, Recording, RecordingPhase, RecordingScope, RecordingStatus } from './recorder.types.ts';
import { PAGE_ORIGINS, RECORDING_DEFAULTS } from './recording.constants.ts';
import { isEvenSide, videoPagePathOf } from './recording.utils.ts';
import { SAMPLE_RATE, STEREO_SHARE } from './soundtrack.constants.ts';

/**
 * A whole number at least 1, from an argument.
 *
 * @param name - The argument's name, for the error.
 * @param text - What was given, or nothing for the default.
 * @param fallback - The default.
 * @returns The number.
 * @throws {Error} For anything else.
 */
const countOf = (name: string, text: string | undefined, fallback: number): number => {
  if (text === undefined) return fallback;
  const count = Number(text);
  if (!Number.isSafeInteger(count) || count < 1) throw new Error(`--${name} takes a whole number, not ${text}`);
  return count;
};

/**
 * Whether an argument names a kind of page.
 *
 * @param text - What was given.
 * @returns Whether it is `video` or `explorer`.
 */
const isPageKind = (text: string): text is RecordedPageKind => text === 'video' || text === 'explorer';

/**
 * Where a page is served, from an argument.
 *
 * @param text - What was given.
 * @returns Its origin (`http://localhost:5181`), whatever path followed it.
 * @throws {Error} For anything that is not an address.
 */
export const originOf = (text: string): string => {
  try {
    return new URL(text).origin;
  } catch (error) {
    throw new Error(`--origin takes an address (${PAGE_ORIGINS.video}), not ${text}`, { cause: error });
  }
};

/**
 * Where a command writes its file: `videos/<fallback>` for none named, `videos/<name>` for a name alone,
 * and a path from the folder the command was run in.
 *
 * @param out - What `--out` says, if anything.
 * @param fallback - The file's name where none is given.
 * @param cwd - The folder the command was run in.
 * @returns The file's path.
 */
export const fileIn = (out: string | undefined, fallback: string, cwd: string): string => {
  if (out === undefined) return join(VIDEOS_FOLDER, fallback);
  if (basename(out) === out) return join(VIDEOS_FOLDER, out);
  return resolve(cwd, out);
};

/**
 * What the command's arguments ask to record.
 *
 * @param args - The arguments after the command: the city, then its options.
 * @param cwd - The folder the command was run in, which a path given is read from (pnpm runs it in the package's).
 * @returns The recording, its defaults filled in.
 * @throws {Error} For no city, an option it does not know, or a value it cannot read.
 */
export const recordingOf = (args: string[], cwd: string): Recording => {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    allowNegative: true,
    options: {
      page: { type: 'string' },
      rehearse: { type: 'boolean' },
      fps: { type: 'string' },
      size: { type: 'string' },
      scale: { type: 'string' },
      seconds: { type: 'string' },
      query: { type: 'string' },
      origin: { type: 'string' },
      out: { type: 'string' },
      status: { type: 'string' },
      music: { type: 'string' },
    },
  });
  const [city] = positionals;
  if (!city || positionals.length > 1) throw new Error('name one city');
  const size = /^(\d+)x(\d+)$/.exec(values.size ?? `${RECORDING_DEFAULTS.width}x${RECORDING_DEFAULTS.height}`);
  if (!size) throw new Error(`--size takes width x height (1920x1080), not ${values.size}`);
  const width = countOf('size', size[1], RECORDING_DEFAULTS.width);
  const height = countOf('size', size[2], RECORDING_DEFAULTS.height);
  if (!isEvenSide(width) || !isEvenSide(height)) throw new Error(`--size takes even sides, as the video is encoded, not ${values.size}`);
  const page = values.page ?? RECORDING_DEFAULTS.page;
  if (!isPageKind(page)) throw new Error(`--page takes video or explorer, not ${page}`);
  return {
    city,
    page,
    rehearse: values.rehearse ?? RECORDING_DEFAULTS.rehearse,
    fps: countOf('fps', values.fps, RECORDING_DEFAULTS.fps),
    width,
    height,
    scale: countOf('scale', values.scale, RECORDING_DEFAULTS.scale),
    seconds: countOf('seconds', values.seconds, RECORDING_DEFAULTS.seconds),
    origin: originOf(values.origin ?? PAGE_ORIGINS[page]),
    query: (values.query ?? RECORDING_DEFAULTS.query).replace(/^\?/, ''),
    out: fileIn(values.out, `${city}.mp4`, cwd),
    status: values.status === undefined ? null : resolve(cwd, values.status),
    music: values.music === undefined ? null : resolve(cwd, values.music),
  };
};

/**
 * Fails at once, and says what to do, when nothing serves the page.
 *
 * @param origin - Where the app with the page should be served.
 * @throws {Error} When nothing answers there.
 */
export const assertServed = async (origin: string): Promise<void> => {
  try {
    await fetch(origin, { method: 'HEAD' });
  } catch (error) {
    throw new Error(`nothing serves the app at ${origin}: start it, or give another origin`, { cause: error });
  }
};

/**
 * Where a video is written until it is whole: beside its file, hidden, so nothing lists it and a video
 * already at the file stays until the new one takes its place.
 *
 * @param out - The video's file.
 * @returns Where it is written meanwhile (`videos/.kyiv.mp4`).
 */
export const writingOf = (out: string): string => join(dirname(out), `.${basename(out)}`);

/**
 * Where a video's sound is made, beside its file, hidden as it is written: its soundtrack, the share of
 * the music's level heard under it, and the video with them, until that takes the written video's place.
 *
 * @param out - The video's file.
 * @returns The three (`videos/.kyiv.mp4.wav`, `videos/.kyiv.mp4.music.wav`, `videos/.kyiv.mp4.sound.mp4`).
 */
export const soundFilesOf = (out: string): { soundtrack: string; music: string; sounded: string } => ({
  soundtrack: `${writingOf(out)}.wav`,
  music: `${writingOf(out)}.music.wav`,
  sounded: `${writingOf(out)}.sound.mp4`,
});

/**
 * A recording as its status file says it.
 *
 * @param recording - The recording.
 * @param pid - The recorder's process.
 * @param phase - How far it has got.
 * @param seconds - How far it has played, seconds of video.
 * @param error - What went wrong, once it failed.
 * @returns Its status.
 */
export const statusOf = (recording: Recording, pid: number, phase: RecordingPhase, seconds: number, error: string | null = null): RecordingStatus => ({
  pid,
  city: recording.city,
  out: recording.out,
  phase,
  seconds,
  limit: recording.seconds,
  error,
});

/**
 * The address of the page recorded.
 *
 * @param recording - The recording.
 * @returns The city's video as the studio has it recorded (`/<city>/preview`) or the site's explorer, with the query given.
 */
export const pageUrlOf = (recording: Recording): string => {
  const city = encodeURIComponent(recording.city);
  const url = new URL(recording.page === 'video' ? videoPagePathOf(recording.city) : `/${city}`, recording.origin);
  url.search = recording.query;
  return url.href;
};

/**
 * Where ffmpeg is: the first of the places it is installed to that has it.
 *
 * @param installed - Whether a file is there.
 * @returns Its path.
 * @throws {Error} For none, saying how to install it.
 */
export const ffmpegPathOf = (installed: (path: string) => boolean): string => {
  const found = FFMPEG_LOCATIONS.find(installed);
  if (!found) throw new Error(`no ffmpeg in ${FFMPEG_LOCATIONS.join(', ')}: install it (brew install ffmpeg)`);
  return found;
};

/**
 * How ffmpeg is called to make the video: JPEG frames on its input, one each frame, into an H.264
 * MP4 every player and YouTube take (4:2:0 colour, its index at the front), near lossless. Its colour
 * is HD's standard, said in the file (BT.709, video range): a JPEG's own, kept, is full range by an older
 * standard, which players guess at, and many guess wrong, showing it washed out or its reds shifted.
 *
 * @param recording - The recording.
 * @returns ffmpeg's arguments.
 */
export const ffmpegArgsOf = (recording: Recording): string[] => [
  '-y',
  '-loglevel',
  'error',
  '-f',
  'image2pipe',
  '-framerate',
  String(recording.fps),
  '-c:v',
  'mjpeg',
  '-i',
  '-',
  '-vf',
  'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709',
  '-c:v',
  'libx264',
  '-preset',
  'medium',
  '-crf',
  '18',
  '-movflags',
  '+faststart',
  recording.out,
];

/**
 * How ffmpeg is called to give a video its sound: its picture kept as it is, frame for frame, and its
 * soundtrack, laid into both channels at its share (`STEREO_SHARE`), as the setup page plays it, in floats,
 * the encoder's own (`fltp`), so its 16 bits are not rounded again on the way, with music under it if given, looped for as long as the video, at the level the page asked for each part of it
 * (`musicOf`), faded in at its start and out at its end; in stereo AAC, as YouTube takes it.
 *
 * @param files - The video without sound, its soundtrack, the music if any, and the video to write.
 * @param files.picture - The video without sound.
 * @param files.soundtrack - Its soundtrack, as long as it (`soundtrackOf`).
 * @param files.music - Music to lie under it, its track and the share of its level heard, sample by sample, as a soundtrack as long; `null` for none.
 * @param files.out - The video to write.
 * @param seconds - How long the video is.
 * @returns ffmpeg's arguments.
 */
export const muxArgsOf = (
  files: { picture: string; soundtrack: string; music: { track: string; levels: string } | null; out: string },
  seconds: number,
): string[] => {
  const format = `aformat=sample_rates=${SAMPLE_RATE}:channel_layouts=stereo`;
  const laid = `[1:a]aformat=sample_fmts=fltp:sample_rates=${SAMPLE_RATE},pan=stereo|c0=${STEREO_SHARE}*c0|c1=${STEREO_SHARE}*c0`;
  const fadeOut = Math.max(0, seconds - MUSIC_FADE_SECONDS.out);
  const music = `[2:a]${format},afade=t=in:d=${MUSIC_FADE_SECONDS.in},afade=t=out:st=${fadeOut}:d=${MUSIC_FADE_SECONDS.out}[f];[3:a]${format}[l];[f][l]amultiply[m]`;
  const graph = files.music === null ? `${laid}[a]` : `${laid}[s];${music};[s][m]amix=inputs=2:duration=first:normalize=0[a]`;
  return [
    '-y',
    '-loglevel',
    'error',
    '-i',
    files.picture,
    '-i',
    files.soundtrack,
    ...(files.music === null ? [] : ['-stream_loop', '-1', '-i', files.music.track, '-i', files.music.levels]),
    '-filter_complex',
    graph,
    '-map',
    '0:v',
    '-map',
    '[a]',
    '-c:v',
    'copy',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-shortest',
    '-movflags',
    '+faststart',
    files.out,
  ];
};

/**
 * Puts a page on a clock only the recorder moves: its time stands still, and the frames it asks for
 * wait, until `raillineageRecorder.advance` moves it on one frame and runs them. A frame can then take as
 * long as it needs to draw and be taken, and the video still plays at an even pace. It is run in the
 * page before any of its own scripts, so it uses nothing from outside itself.
 *
 * @param scope - The page's globals: its `window`.
 */
export const installRecordingClock = (scope: RecordingScope): void => {
  const started = scope.Date.now();
  let elapsed = 0;
  let nextHandle = 1;
  let waiting = new Map<number, (time: number) => void>();
  scope.performance.now = () => elapsed;
  scope.Date.now = () => started + elapsed;
  scope.requestAnimationFrame = callback => {
    const handle = nextHandle++;
    waiting.set(handle, callback);
    return handle;
  };
  scope.cancelAnimationFrame = handle => waiting.delete(handle);
  scope.raillineageRecorder = {
    advance: milliseconds => {
      elapsed += milliseconds;
      // Those asked for while these run wait for the next frame, as in a browser.
      const due = waiting;
      waiting = new Map();
      for (const callback of due.values()) callback(elapsed);
    },
  };
};

/**
 * Draws the page again at the moment it is held at, and says whether that is all of it: the frames it
 * asked for run first, as what came meanwhile is drawn by them or asks for more, and the question is
 * asked in the same turn, so nothing can land between the drawing and the answer. A page with no handle
 * yet has nothing to wait for. Run in the page, so it uses nothing from outside itself.
 *
 * @param scope - The page's globals: its `window`.
 * @returns Whether a frame can be taken.
 */
export const drawnOnceHeld = (scope: DrawnScope): boolean => {
  scope.raillineageRecorder?.advance(0);
  return scope.raillineageVideo?.drawn() ?? true;
};

/**
 * Waits for a frame to be drawn, or for as long as a frame may wait.
 *
 * @param drawn - Draws the frame again, saying whether it is whole.
 * @param wait - Waits a little.
 * @param timedOut - Whether the frame has waited as long as it may.
 */
export const untilDrawn = async (drawn: () => Promise<boolean>, wait: () => Promise<unknown>, timedOut: () => boolean): Promise<void> => {
  while (!(await drawn()) && !timedOut()) await wait();
};

/**
 * How Chrome is started for a recording: the one installed, the page at its size, drawn at its scale, and
 * asking for all the motion there is, whatever the machine's own setting: what rolls in the video
 * follows the preference (`CountingNumber`), and the recording says what it wants. Ctrl+C and a stop
 * signal are the recorder's own (`cli.ts`): Playwright's would end the process before it could cancel.
 *
 * @param recording - The recording.
 * @returns The options.
 */
export const launchOptionsOf = (recording: Recording): Parameters<BrowserType['launchPersistentContext']>[1] => ({
  channel: 'chrome',
  viewport: { width: recording.width, height: recording.height },
  deviceScaleFactor: recording.scale,
  reducedMotion: 'no-preference',
  handleSIGINT: false,
  handleSIGTERM: false,
});
