import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, onTestFinished, test, vi } from 'vitest';
import { CHECK_FILES } from '../../../src/youtube/check.constants.ts';
import { YouTubeChecker } from '../../../src/youtube/check.service.ts';
import type { YouTubeCheck } from '../../../src/youtube/check.types.ts';

/** Scores for four frames, the third smeared. */
const SCORES = ['n:1 Y:0.99 All:0.990000 (20.0)', 'n:2 Y:0.98 All:0.980000 (17.0)', 'n:3 Y:0.70 All:0.700000 (5.2)', 'n:4 Y:0.97 All:0.970000 (15.2)'].join(
  '\\n',
);

/** A stand-in ffmpeg that does each step's part in the folder it runs in, and notes how it was called. */
const DOES_ITS_PART = String.raw`case "$*" in
  *"-pass 1"*) echo notes > passes-0.log;;
  *"-pass 2"*) printf copy > "$out";;
  *ssim*) printf '${SCORES}\n' > ${CHECK_FILES.scores};;
  *hstack*) printf picture > "$out";;
esac`;

/**
 * A check of a video in a folder of the test's own, with stand-ins for ffmpeg and ffprobe there.
 *
 * @param ffmpegDoes - What the stand-in ffmpeg does, in `sh`; its last argument is in `$out`.
 * @returns The check, where ffmpeg is, and the file its calls are noted in.
 */
const checkApart = (ffmpegDoes: string) => {
  const folder = mkdtempSync(join(tmpdir(), 'raillineage-check-'));
  onTestFinished(() => rmSync(folder, { recursive: true, force: true }));
  const calls = join(folder, 'calls');
  const ffmpeg = join(folder, 'ffmpeg');
  writeFileSync(ffmpeg, `#!/bin/sh\nfor out; do :; done\necho "$*" >> "${calls}"\n${ffmpegDoes}\n`);
  writeFileSync(join(folder, 'ffprobe'), `#!/bin/sh\necho '{"streams":[{"width":3840,"height":2160,"r_frame_rate":"1/1"}]}'\n`);
  chmodSync(ffmpeg, 0o755);
  chmodSync(join(folder, 'ffprobe'), 0o755);
  const video = join(folder, 'kyiv.mp4');
  writeFileSync(video, 'video');
  const check: YouTubeCheck = { video, from: 10, seconds: null, out: join(folder, 'kyiv.check') };
  return { check, ffmpeg, calls };
};

describe('YouTubeChecker', () => {
  test("makes YouTube's copy in two passes, scores it, pictures the worst moments and says what it found", async () => {
    const { check, ffmpeg, calls } = checkApart(DOES_ITS_PART);
    const report = vi.fn();
    const findings = await new YouTubeChecker({ ffmpeg, report }).check(check);

    expect(findings).toEqual({
      average: (0.99 + 0.98 + 0.7 + 0.97) / 4,
      smeared: 1 / 4,
      worst: [
        { seconds: 12, similarity: 0.7 },
        { seconds: 10, similarity: 0.99 },
      ],
    });
    expect(readFileSync(join(check.out, CHECK_FILES.copy), 'utf8')).toBe('copy');
    expect(readFileSync(join(check.out, 'worst-1.png'), 'utf8')).toBe('picture');
    expect(existsSync(join(check.out, 'worst-2.png'))).toBe(true);
    expect(existsSync(join(check.out, `${CHECK_FILES.passes}-0.log`))).toBe(false);
    expect(
      readFileSync(calls, 'utf8')
        .trim()
        .split('\n')
        .map(call => /-pass \d|ssim|hstack/.exec(call)?.[0]),
    ).toEqual(['-pass 1', '-pass 2', 'ssim', 'hstack', 'hstack']);
    expect(report).toHaveBeenCalledWith('kyiv.mp4 as YouTube streams it at 1080p: 1920 × 1080, VP9 at 2.5 Mbps');
    expect(report).toHaveBeenLastCalledWith(`YouTube's copy to watch: ${join(check.out, CHECK_FILES.copy)}`);
  });

  test('says there is no video, ffmpeg never called', async () => {
    const { check, ffmpeg, calls } = checkApart(DOES_ITS_PART);
    const missing = { ...check, video: join(check.out, 'none.mp4') };
    await expect(new YouTubeChecker({ ffmpeg, report: vi.fn() }).check(missing)).rejects.toThrow(`no video at ${missing.video}`);
    expect(existsSync(calls)).toBe(false);
  });

  test("says what ffmpeg said when it fails, its passes' notes removed", async () => {
    const { check, ffmpeg } = checkApart('echo notes > passes-0.log; echo "no libvpx" >&2; exit 1');
    await expect(new YouTubeChecker({ ffmpeg, report: vi.fn() }).check(check)).rejects.toThrow('ffmpeg failed (1): no libvpx');
    expect(existsSync(join(check.out, `${CHECK_FILES.passes}-0.log`))).toBe(false);
  });

  test('says no frame was scored, for a check that starts past the end', async () => {
    const { check, ffmpeg } = checkApart(`touch ${CHECK_FILES.scores}`);
    await expect(new YouTubeChecker({ ffmpeg, report: vi.fn() }).check(check)).rejects.toThrow('no frames scored: is 10 s within the video?');
  });
});
