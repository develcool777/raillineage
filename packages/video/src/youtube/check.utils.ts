import { basename, dirname, extname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { fileIn } from '../recorder/recorder.utils.ts';
import {
  CHECK_FILES,
  FRAME_COUNT_STAMPS,
  SMEARED_SIMILARITY,
  VP9_SPEED,
  WORST_GAP_SECONDS,
  WORST_MOMENTS,
  YOUTUBE_BITRATES,
  YOUTUBE_SHORT_SIDE,
} from './check.constants.ts';
import type { CheckFindings, FrameScore, FrameSize, VideoFacts, YouTubeCheck } from './check.types.ts';

/**
 * A number of seconds, from an argument.
 *
 * @param name - The argument's name, for the error.
 * @param text - What was given.
 * @param least - The least it may be; above it, unless `0`, which it may be.
 * @returns The seconds.
 * @throws {Error} For anything else.
 */
const secondsOf = (name: string, text: string, least: 0 | 'above 0'): number => {
  const seconds = Number(text);
  const fits = least === 0 ? seconds >= 0 : seconds > 0;
  if (text.trim() === '' || !Number.isFinite(seconds) || !fits)
    throw new Error(`--${name} takes seconds, ${least === 0 ? 'from 0' : 'more than 0'}, not ${text}`);
  return seconds;
};

/**
 * What the command's arguments ask to check.
 *
 * @param args - The arguments after the command: the video, then its options.
 * @param cwd - The folder the command was run in, which a path given is read from.
 * @returns The check: the whole video, its findings in `videos/<name>.check/`, unless asked otherwise; a video named alone is one in `videos/`.
 * @throws {Error} For no video, more than one, an option it does not know, or seconds it cannot read.
 */
export const youTubeCheckOf = (args: string[], cwd: string): YouTubeCheck => {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { from: { type: 'string' }, seconds: { type: 'string' }, out: { type: 'string' } },
  });
  const [named] = positionals;
  if (!named || positionals.length > 1) throw new Error('name one video');
  const video = fileIn(named, named, cwd);
  return {
    video,
    from: values.from === undefined ? 0 : secondsOf('from', values.from, 0),
    seconds: values.seconds === undefined ? null : secondsOf('seconds', values.seconds, 'above 0'),
    out: fileIn(values.out, `${basename(video, extname(video))}.check`, cwd),
  };
};

/**
 * Where ffprobe is: beside ffmpeg, as every install puts it.
 *
 * @param ffmpeg - Where ffmpeg is.
 * @returns Its path.
 */
export const ffprobePathOf = (ffmpeg: string): string => join(dirname(ffmpeg), 'ffprobe');

/**
 * How ffprobe is asked for a video's size and frame rate.
 *
 * @param video - The video.
 * @returns ffprobe's arguments.
 */
export const probeArgsOf = (video: string): string[] => [
  '-v',
  'error',
  '-select_streams',
  'v:0',
  '-show_entries',
  'stream=width,height,r_frame_rate',
  '-of',
  'json',
  video,
];

/**
 * A video's size and frame rate, from what ffprobe said.
 *
 * @param probed - ffprobe's answer, its JSON.
 * @returns Them.
 * @throws {Error} For an answer with no picture in it.
 */
export const videoFactsOf = (probed: string): VideoFacts => {
  const { streams } = JSON.parse(probed) as { streams?: { width?: number; height?: number; r_frame_rate?: string }[] };
  const [stream] = streams ?? [];
  const [frames = 0, per = 0] = (stream?.r_frame_rate ?? '').split('/').map(Number);
  const facts = { width: stream?.width ?? 0, height: stream?.height ?? 0, fps: frames / per };
  // A rate of 0/0 is NaN, which no comparison passes.
  if (!(facts.width > 0 && facts.height > 0 && facts.fps > 0)) throw new Error('no picture in it: is it a video?');
  return facts;
};

/**
 * The size YouTube's 1080p copy of a video is: its short side `YOUTUBE_SHORT_SIDE`, the other as its
 * shape has it, even.
 *
 * @param facts - The video.
 * @returns The copy's size.
 */
export const youTubeSizeOf = ({ width, height }: VideoFacts): FrameSize => {
  const longSide = 2 * Math.round((YOUTUBE_SHORT_SIDE * Math.max(width, height)) / Math.min(width, height) / 2);
  return width >= height ? { width: longSide, height: YOUTUBE_SHORT_SIDE } : { width: YOUTUBE_SHORT_SIDE, height: longSide };
};

/**
 * What YouTube streams a video's 1080p at, by its frame rate.
 *
 * @param fps - Its frames a second.
 * @returns Bits a second.
 */
export const youTubeBitrateOf = (fps: number): number => (fps > 30 ? YOUTUBE_BITRATES.above30 : YOUTUBE_BITRATES.upTo30);

/**
 * The part of the video checked, as ffmpeg's input options: where it starts and how long it runs.
 *
 * @param check - The check.
 * @param from - Where it starts in the file read, seconds.
 * @returns Them, before the file's `-i`.
 */
const partOf = (check: YouTubeCheck, from: number): string[] => [
  ...(from > 0 ? ['-ss', String(from)] : []),
  ...(check.seconds === null ? [] : ['-t', String(check.seconds)]),
];

/**
 * The scale filter that brings the recording to the copy's size, as YouTube does, sharp.
 *
 * @param size - The copy's size.
 * @returns The filter.
 */
const scaledTo = (size: FrameSize): string => `scale=${size.width}:${size.height}:flags=lanczos`;

/**
 * How ffmpeg makes YouTube's 1080p copy of the video, in one of its two passes: VP9 at YouTube's
 * bitrate, the first pass learning where the bits are needed, the second spending them. Run in the
 * check's folder, which its files are named from.
 *
 * @param check - The check.
 * @param facts - The video.
 * @param pass - The pass.
 * @returns ffmpeg's arguments.
 */
export const copyArgsOf = (check: YouTubeCheck, facts: VideoFacts, pass: 1 | 2): string[] => [
  '-y',
  '-loglevel',
  'error',
  ...partOf(check, check.from),
  '-i',
  check.video,
  '-vf',
  scaledTo(youTubeSizeOf(facts)),
  '-c:v',
  'libvpx-vp9',
  '-b:v',
  String(youTubeBitrateOf(facts.fps)),
  '-deadline',
  'good',
  '-cpu-used',
  String(VP9_SPEED),
  '-row-mt',
  '1',
  '-colorspace',
  'bt709',
  '-color_primaries',
  'bt709',
  '-color_trc',
  'bt709',
  '-color_range',
  'tv',
  '-an',
  '-pass',
  String(pass),
  '-passlogfile',
  CHECK_FILES.passes,
  ...(pass === 1 ? ['-f', 'null', '-'] : [CHECK_FILES.copy]),
];

/**
 * How ffmpeg scores each frame of the copy against the recording's, brought to its size: SSIM, into
 * `CHECK_FILES.scores`. Run in the check's folder.
 *
 * @param check - The check.
 * @param facts - The video.
 * @returns ffmpeg's arguments.
 */
export const scoreArgsOf = (check: YouTubeCheck, facts: VideoFacts): string[] => [
  '-loglevel',
  'error',
  '-i',
  CHECK_FILES.copy,
  ...partOf(check, check.from),
  '-i',
  check.video,
  '-lavfi',
  `[1]${FRAME_COUNT_STAMPS},${scaledTo(youTubeSizeOf(facts))},format=yuv420p[recorded];[0]${FRAME_COUNT_STAMPS},format=yuv420p[copy];[copy][recorded]ssim=stats_file=${CHECK_FILES.scores}`,
  '-f',
  'null',
  '-',
];

/** A line of ffmpeg's SSIM scores: the frame, counted from 1, and its similarity, `All`. */
const SCORE_LINE = /^n:(\d+)\b.*\bAll:([\d.]+)/;

/**
 * Each frame's similarity, from ffmpeg's SSIM scores.
 *
 * @param scores - The scores file, a line a frame.
 * @param facts - The video.
 * @param from - Where the check started in it, seconds.
 * @returns A score a frame, in order, each at its time in the video.
 */
export const frameScoresOf = (scores: string, facts: VideoFacts, from: number): FrameScore[] =>
  scores.split('\n').flatMap(line => {
    const [, frame, similarity] = SCORE_LINE.exec(line) ?? [];
    return frame === undefined || similarity === undefined ? [] : [{ seconds: from + (Number(frame) - 1) / facts.fps, similarity: Number(similarity) }];
  });

/**
 * The least alike moments: the worst frames, each at least `WORST_GAP_SECONDS` from a worse one.
 *
 * @param scores - Each frame's score.
 * @returns At most `WORST_MOMENTS`, worst first.
 */
const worstOf = (scores: FrameScore[]): FrameScore[] => {
  const worst: FrameScore[] = [];
  for (const score of scores.toSorted((first, second) => first.similarity - second.similarity)) {
    if (worst.length === WORST_MOMENTS) break;
    if (worst.every(moment => Math.abs(moment.seconds - score.seconds) >= WORST_GAP_SECONDS)) worst.push(score);
  }
  return worst;
};

/**
 * What a check finds from each frame's score.
 *
 * @param scores - Each frame's score; at least one.
 * @returns The average, the share smeared and the worst moments.
 */
export const findingsOf = (scores: FrameScore[]): CheckFindings => ({
  average: scores.reduce((sum, score) => sum + score.similarity, 0) / scores.length,
  smeared: scores.filter(score => score.similarity < SMEARED_SIMILARITY).length / scores.length,
  worst: worstOf(scores),
});

/**
 * The picture of a worst moment: the recording, brought to the copy's size, on the left, and YouTube's
 * copy on the right. Each is sought half a frame early, so each lands on the moment's frame though
 * the copy's times are rounded to the millisecond, and the two are paired by count. Run in the check's
 * folder.
 *
 * @param check - The check.
 * @param facts - The video.
 * @param moment - The moment.
 * @param picture - The picture's file.
 * @returns ffmpeg's arguments.
 */
export const pictureArgsOf = (check: YouTubeCheck, facts: VideoFacts, moment: FrameScore, picture: string): string[] => {
  const early = moment.seconds - 1 / facts.fps / 2;
  return [
    '-y',
    '-loglevel',
    'error',
    '-ss',
    String(Math.max(0, early)),
    '-i',
    check.video,
    '-ss',
    String(Math.max(0, early - check.from)),
    '-i',
    CHECK_FILES.copy,
    '-filter_complex',
    `[0]${FRAME_COUNT_STAMPS},${scaledTo(youTubeSizeOf(facts))}[recorded];[1]${FRAME_COUNT_STAMPS}[copy];[recorded][copy]hstack`,
    '-frames:v',
    '1',
    picture,
  ];
};

/**
 * A worst moment's picture's file.
 *
 * @param place - Its place among the worst, from 0.
 * @returns The file's name, in the check's folder.
 */
export const pictureOf = (place: number): string => `worst-${place + 1}.png`;

/**
 * A time in a video as its player shows it.
 *
 * @param seconds - The time.
 * @returns `2:16.2`.
 */
const clockOf = (seconds: number): string => {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${(seconds - minutes * 60).toFixed(1).padStart(4, '0')}`;
};

/**
 * What a check says it found.
 *
 * @param findings - What it found.
 * @param out - Its folder.
 * @returns Its lines: how alike on average, how much smeared, and each worst moment with its picture.
 */
export const findingsReportOf = (findings: CheckFindings, out: string): string[] => [
  `similarity ${findings.average.toFixed(3)} on average (1 the same picture)`,
  `${(findings.smeared * 100).toFixed(1)}% of frames smeared (below ${SMEARED_SIMILARITY})`,
  ...findings.worst.map((moment, place) => `worst at ${clockOf(moment.seconds)}: ${moment.similarity.toFixed(3)}, ${join(out, pictureOf(place))}`),
  `YouTube's copy to watch: ${join(out, CHECK_FILES.copy)}`,
];
