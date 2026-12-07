import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { basename, join } from 'node:path';
import { ffmpegPathOf } from '../recorder/recorder.utils.ts';
import { runToEnd } from '../recorder/tool.service.ts';
import { CHECK_FILES } from './check.constants.ts';
import type { CheckerOptions, CheckFindings, YouTubeCheck } from './check.types.ts';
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
  youTubeSizeOf,
} from './check.utils.ts';

/**
 * Checks a recording as YouTube streams it at 1080p, where a video looks as good as its bitrate lets
 * it: YouTube's copy made as YouTube makes it (VP9 at its bitrate, in two passes), then each of its
 * frames scored against the recording's (SSIM). It says how alike they are, how much is smeared, and
 * pictures the worst moments side by side, so a change to how a video looks is measured, not guessed.
 */
export class YouTubeChecker {
  /** What it says as it goes. */
  private readonly report: (line: string) => void;
  /** Finds ffmpeg, or says how to install it. */
  private readonly ffmpegPath: () => string;

  /**
   * A checker.
   *
   * @param options - What it says as it goes, and where ffmpeg is.
   */
  public constructor(options: CheckerOptions) {
    this.report = options.report;
    this.ffmpegPath = () => options.ffmpeg ?? ffmpegPathOf(existsSync);
  }

  /**
   * Checks a video, its findings written in its folder.
   *
   * @param check - The check.
   * @returns What it found.
   * @throws {Error} For no video there, no ffmpeg installed, a file with no picture, or ffmpeg failing: what it said.
   */
  public async check(check: YouTubeCheck): Promise<CheckFindings> {
    if (!existsSync(check.video)) throw new Error(`no video at ${check.video}`);
    const ffmpeg = this.ffmpegPath();
    const facts = videoFactsOf(await runToEnd(ffprobePathOf(ffmpeg), probeArgsOf(check.video)));
    mkdirSync(check.out, { recursive: true });
    const size = youTubeSizeOf(facts);
    this.report(`${basename(check.video)} as YouTube streams it at 1080p: ${size.width} × ${size.height}, VP9 at ${youTubeBitrateOf(facts.fps) / 1e6} Mbps`);
    try {
      this.report('copying it, first pass');
      await runToEnd(ffmpeg, copyArgsOf(check, facts, 1), { cwd: check.out });
      this.report('copying it, second pass');
      await runToEnd(ffmpeg, copyArgsOf(check, facts, 2), { cwd: check.out });
    } finally {
      rmSync(join(check.out, `${CHECK_FILES.passes}-0.log`), { force: true });
    }
    this.report('scoring each frame against the recording');
    await runToEnd(ffmpeg, scoreArgsOf(check, facts), { cwd: check.out });
    const scores = frameScoresOf(readFileSync(join(check.out, CHECK_FILES.scores), 'utf8'), facts, check.from);
    if (scores.length === 0) throw new Error(`no frames scored: is ${check.from} s within the video?`);
    const findings = findingsOf(scores);
    for (const [place, moment] of findings.worst.entries()) await runToEnd(ffmpeg, pictureArgsOf(check, facts, moment, pictureOf(place)), { cwd: check.out });
    for (const line of findingsReportOf(findings, check.out)) this.report(line);
    return findings;
  }
}
