import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { VIDEOS_FOLDER } from '../../../src/recorder/recorder.constants.ts';
import { CHECK_FILES, FRAME_COUNT_STAMPS, SMEARED_SIMILARITY, YOUTUBE_BITRATES } from '../../../src/youtube/check.constants.ts';
import type { FrameScore, VideoFacts, YouTubeCheck } from '../../../src/youtube/check.types.ts';
import {
  copyArgsOf,
  ffprobePathOf,
  findingsOf,
  findingsReportOf,
  frameScoresOf,
  pictureArgsOf,
  pictureOf,
  probeArgsOf,
  scoreArgsOf,
  videoFactsOf,
  youTubeBitrateOf,
  youTubeCheckOf,
  youTubeSizeOf,
} from '../../../src/youtube/check.utils.ts';

/** The folder the command was typed in. */
const TYPED_IN = '/home/someone/raillineage';

/** A 4K recording at 60 frames a second. */
const RECORDED: VideoFacts = { width: 3840, height: 2160, fps: 60 };

/** A check of a part of a recording. */
const PART: YouTubeCheck = { video: '/videos/kyiv.mp4', from: 120, seconds: 20, out: '/videos/kyiv.check' };

/**
 * A score, for a moment.
 *
 * @param seconds - Where it is.
 * @param similarity - How alike.
 * @returns The score.
 */
const scoreAt = (seconds: number, similarity: number): FrameScore => ({ seconds, similarity });

describe('CheckUtils', () => {
  describe('youTubeCheckOf', () => {
    test('checks a video named alone in videos/, whole, its findings in a folder beside it', () => {
      expect(youTubeCheckOf(['kyiv.mp4'], TYPED_IN)).toEqual({
        video: join(VIDEOS_FOLDER, 'kyiv.mp4'),
        from: 0,
        seconds: null,
        out: join(VIDEOS_FOLDER, 'kyiv.check'),
      });
    });

    test('reads a path from where the command was typed, and a part of it', () => {
      expect(youTubeCheckOf(['clips/kyiv-2070.mp4', '--from', '120', '--seconds', '20.5', '--out', 'found'], TYPED_IN)).toEqual({
        video: join(TYPED_IN, 'clips/kyiv-2070.mp4'),
        from: 120,
        seconds: 20.5,
        out: join(VIDEOS_FOLDER, 'found'),
      });
    });

    test('refuses no video, two, and seconds it cannot read', () => {
      expect(() => youTubeCheckOf([], TYPED_IN)).toThrow('name one video');
      expect(() => youTubeCheckOf(['a.mp4', 'b.mp4'], TYPED_IN)).toThrow('name one video');
      expect(() => youTubeCheckOf(['a.mp4', '--from=-1'], TYPED_IN)).toThrow('--from takes seconds, from 0, not -1');
      expect(() => youTubeCheckOf(['a.mp4', '--seconds', '0'], TYPED_IN)).toThrow('--seconds takes seconds, more than 0, not 0');
      expect(() => youTubeCheckOf(['a.mp4', '--seconds', ' '], TYPED_IN)).toThrow('--seconds takes seconds');
      expect(() => youTubeCheckOf(['a.mp4', '--speed', '2'], TYPED_IN)).toThrow("Unknown option '--speed'");
    });
  });

  describe('videoFactsOf', () => {
    test('reads the size and frame rate ffprobe gives', () => {
      expect(ffprobePathOf('/opt/homebrew/bin/ffmpeg')).toBe('/opt/homebrew/bin/ffprobe');
      expect(probeArgsOf('/videos/kyiv.mp4').at(-1)).toBe('/videos/kyiv.mp4');
      expect(videoFactsOf('{"streams":[{"width":2160,"height":3840,"r_frame_rate":"30000/1001"}]}')).toEqual({
        width: 2160,
        height: 3840,
        fps: 30_000 / 1001,
      });
    });

    test('refuses a file with no picture', () => {
      expect(() => videoFactsOf('{"streams":[]}')).toThrow('no picture in it');
      expect(() => videoFactsOf('{}')).toThrow('no picture in it');
      expect(() => videoFactsOf('{"streams":[{"width":1920,"height":1080,"r_frame_rate":"0/0"}]}')).toThrow('no picture in it');
    });
  });

  describe('youTubeSizeOf', () => {
    test("brings a video's short side to 1080, wide or tall, the other side even", () => {
      expect(youTubeSizeOf(RECORDED)).toEqual({ width: 1920, height: 1080 });
      expect(youTubeSizeOf({ width: 2160, height: 3840, fps: 60 })).toEqual({ width: 1080, height: 1920 });
      expect(youTubeSizeOf({ width: 2560, height: 1080, fps: 60 })).toEqual({ width: 2560, height: 1080 });
      expect(youTubeSizeOf({ width: 1000, height: 999, fps: 60 })).toEqual({ width: 1082, height: 1080 });
    });
  });

  describe('youTubeBitrateOf', () => {
    test('gives 60 frames a second more than 30', () => {
      expect(youTubeBitrateOf(60)).toBe(YOUTUBE_BITRATES.above30);
      expect(youTubeBitrateOf(30)).toBe(YOUTUBE_BITRATES.upTo30);
      expect(youTubeBitrateOf(24)).toBe(YOUTUBE_BITRATES.upTo30);
    });
  });

  describe('copyArgsOf', () => {
    test("makes YouTube's copy of the part checked, VP9 at its bitrate, in two passes, the second into the copy", () => {
      const first = copyArgsOf(PART, RECORDED, 1);
      expect(first.join(' ')).toContain('-ss 120 -t 20 -i /videos/kyiv.mp4 -vf scale=1920:1080:flags=lanczos -c:v libvpx-vp9 -b:v 3500000');
      expect(first.join(' ')).toContain(`-pass 1 -passlogfile ${CHECK_FILES.passes} -f null -`);
      expect(copyArgsOf(PART, RECORDED, 2).join(' ')).toMatch(new RegExp(`-pass 2 -passlogfile ${CHECK_FILES.passes} ${CHECK_FILES.copy}$`));
    });

    test('reads the whole video when no part is asked for', () => {
      expect(copyArgsOf({ ...PART, from: 0, seconds: null }, RECORDED, 2).slice(0, 5)).toEqual(['-y', '-loglevel', 'error', '-i', '/videos/kyiv.mp4']);
    });
  });

  describe('scoreArgsOf', () => {
    test('scores the copy against the same part of the recording, brought to its size, frame paired with frame by count', () => {
      const args = scoreArgsOf(PART, RECORDED).join(' ');
      expect(args).toContain(`-i ${CHECK_FILES.copy} -ss 120 -t 20 -i /videos/kyiv.mp4`);
      expect(args).toContain(
        `[1]${FRAME_COUNT_STAMPS},scale=1920:1080:flags=lanczos,format=yuv420p[recorded];[0]${FRAME_COUNT_STAMPS},format=yuv420p[copy];[copy][recorded]ssim=stats_file=${CHECK_FILES.scores}`,
      );
    });
  });

  describe('frameScoresOf', () => {
    test("reads each frame's similarity at its time in the video", () => {
      const scores = ['n:1 Y:0.97 U:0.99 V:0.99 All:0.980000 (17.0)', 'n:2 Y:0.90 U:0.98 V:0.98 All:0.920500 (11.0)', ''].join('\n');
      expect(frameScoresOf(scores, RECORDED, 120)).toEqual([scoreAt(120, 0.98), scoreAt(120 + 1 / 60, 0.9205)]);
      expect(frameScoresOf('', RECORDED, 0)).toEqual([]);
    });
  });

  describe('findingsOf', () => {
    test('says how alike on average, the share smeared, and the worst moments, each apart from a worse one', () => {
      const scores = [scoreAt(1, 0.99), scoreAt(2, 0.8), scoreAt(2.5, 0.7), scoreAt(5, 0.95), scoreAt(9, 0.9), scoreAt(12, 0.92)];
      const findings = findingsOf(scores);
      expect(findings.average).toBeCloseTo((0.99 + 0.8 + 0.7 + 0.95 + 0.9 + 0.92) / 6);
      expect(findings.smeared).toBeCloseTo(4 / 6);
      expect(findings.worst).toEqual([scoreAt(2.5, 0.7), scoreAt(9, 0.9), scoreAt(12, 0.92)]);
    });

    test('smears nothing at the line itself, and finds fewer worst moments in a short check', () => {
      expect(findingsOf([scoreAt(0, SMEARED_SIMILARITY), scoreAt(1, 1)])).toEqual({
        average: (SMEARED_SIMILARITY + 1) / 2,
        smeared: 0,
        worst: [scoreAt(0, SMEARED_SIMILARITY)],
      });
    });
  });

  describe('pictureArgsOf', () => {
    test('puts the recording at a moment beside the copy at the same moment, from where the check started, each sought half a frame early', () => {
      const args = pictureArgsOf(PART, RECORDED, scoreAt(126.5, 0.75), pictureOf(0));
      const early = 126.5 - 1 / 120;
      expect(args.join(' ')).toContain(`-ss ${early} -i /videos/kyiv.mp4 -ss ${early - 120} -i ${CHECK_FILES.copy}`);
      expect(args.join(' ')).toContain(
        `[0]${FRAME_COUNT_STAMPS},scale=1920:1080:flags=lanczos[recorded];[1]${FRAME_COUNT_STAMPS}[copy];[recorded][copy]hstack -frames:v 1 worst-1.png`,
      );
    });

    test('seeks no earlier than the start, for the first frame', () => {
      const args = pictureArgsOf({ ...PART, from: 0 }, RECORDED, scoreAt(0, 0.75), pictureOf(0));
      expect(args.join(' ')).toContain(`-ss 0 -i /videos/kyiv.mp4 -ss 0 -i ${CHECK_FILES.copy}`);
    });
  });

  describe('findingsReportOf', () => {
    test('says the average, the share smeared, each worst moment at its time with its picture, and the copy', () => {
      const report = findingsReportOf({ average: 0.96875, smeared: 0.1166, worst: [scoreAt(136.2, 0.7485), scoreAt(7, 0.8)] }, '/videos/kyiv.check');
      expect(report).toEqual([
        'similarity 0.969 on average (1 the same picture)',
        `11.7% of frames smeared (below ${SMEARED_SIMILARITY})`,
        'worst at 2:16.2: 0.749, /videos/kyiv.check/worst-1.png',
        'worst at 0:07.0: 0.800, /videos/kyiv.check/worst-2.png',
        "YouTube's copy to watch: /videos/kyiv.check/youtube.webm",
      ]);
    });
  });
});
