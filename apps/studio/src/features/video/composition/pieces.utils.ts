import { fadedIn } from '@raillineage/core/motion.utils';
import { PIECE_MOTIONS } from '~/features/video/composition/composition.constants';
import type { CarriedPiece, OwnPiece, PieceRun, PieceRuns, PlacedClip, VideoPiece } from '~/features/video/composition/composition.types';
import { FADE_MS } from '~/features/video/video.constants';
import type { VideoLayers, VideoMoment } from '~/features/video/video.types';

/**
 * A carried piece's runs over a video's clips: one through each row of clips that shows it, from the first
 * one's start, coming in as it does; to as the next clip, which does not show it, comes, and a fade after
 * (`PieceMotion.goes`), or, going with its clip, the last one's end, fading out before it. One to the
 * video's last clip that goes as the next comes never goes: it stays when the video is over.
 *
 * @param clips - The video's clips, placed.
 * @param piece - The piece.
 * @returns Its runs, in order.
 */
const carriedRunsOf = (clips: readonly PlacedClip[], piece: CarriedPiece): PieceRun[] => {
  const { inMs, outMs, goes } = PIECE_MOTIONS[piece];
  const runs: PieceRun[] = [];
  for (const clip of clips) {
    if (!clip.pieces.shows.includes(piece)) continue;
    const next = clips[clip.place + 1];
    const asTheNextComes = next ? next.start + outMs / 1000 : Infinity;
    const to = goes === 'withItsClip' ? clip.start + clip.seconds : asTheNextComes;
    const last = runs.at(-1);
    if (last && clips[clip.place - 1]?.pieces.shows.includes(piece) === true) runs[runs.length - 1] = { ...last, to };
    else runs.push({ from: clip.start, to, inMs, outMs, clip: clip.place });
  }
  return runs;
};

/**
 * A piece's runs over a video's clips where each that has it shows it as its own: from its start, for as
 * long as it says, fading in and out within it.
 *
 * @param clips - The video's clips, placed.
 * @param piece - The piece.
 * @returns Its runs, in order.
 */
const ownRunsOf = (clips: readonly PlacedClip[], piece: OwnPiece): PieceRun[] =>
  clips.flatMap(clip =>
    clip.pieces.own
      .filter(own => own.piece === piece)
      .map(({ forMs }) => ({ from: clip.start, to: clip.start + forMs / 1000, inMs: FADE_MS, outMs: FADE_MS, clip: clip.place })),
  );

/**
 * Every piece's runs over a video's clips: those its clips carry (`carriedRunsOf`), and their own (`ownRunsOf`).
 *
 * @param clips - The video's clips, placed.
 * @returns Each piece's runs.
 */
export const runsOf = (clips: readonly PlacedClip[]): PieceRuns => ({
  minimap: carriedRunsOf(clips, 'minimap'),
  date: carriedRunsOf(clips, 'date'),
  totals: carriedRunsOf(clips, 'totals'),
  panels: carriedRunsOf(clips, 'panels'),
  end: carriedRunsOf(clips, 'end'),
  planEnd: carriedRunsOf(clips, 'planEnd'),
  dim: carriedRunsOf(clips, 'dim'),
  title: ownRunsOf(clips, 'title'),
  planIntro: ownRunsOf(clips, 'planIntro'),
});

/**
 * The run of a piece at a time: the one from before it to after it.
 *
 * @param runs - The piece's runs.
 * @param seconds - Seconds into the video.
 * @returns The run; `null` while the piece is not shown.
 */
export const runAt = (runs: readonly PieceRun[], seconds: number): PieceRun | null => runs.find(run => run.from <= seconds && seconds < run.to) ?? null;

/**
 * How much of a piece shows at a time: fading in from its run's start and out to its end.
 *
 * @param runs - The piece's runs.
 * @param seconds - Seconds into the video.
 * @returns Its opacity, 0 to 1.
 */
export const shownIn = (runs: readonly PieceRun[], seconds: number): number => {
  const run = runAt(runs, seconds);
  return run ? Math.min(fadedIn((seconds - run.from) * 1000, run.inMs), fadedIn((run.to - seconds) * 1000, run.outMs)) : 0;
};

/**
 * How long a piece has shown at a time, ms, which its numbers count by: rested on while it is not shown.
 *
 * @param runs - The piece's runs.
 * @param seconds - Seconds into the video.
 * @returns Ms since its run started; `Infinity` while it is not shown.
 */
export const countedIn = (runs: readonly PieceRun[], seconds: number): number => {
  const run = runAt(runs, seconds);
  return run ? (seconds - run.from) * 1000 : Infinity;
};

/**
 * How much of each piece over the map shows at a moment, as its runs have it (`shownIn`); and with them, the
 * haze the far city fades into at the top of the frame, as the minimap does while the map is seen tilted; and
 * a caption, in as its change starts, out once it ends, never more than the date.
 *
 * @param runs - Each piece's runs over the video.
 * @param moment - Its time, whether it is seen tilted, and the change captioned.
 * @returns Each piece's opacity, 0 to 1.
 */
export const videoLayersOf = (runs: PieceRuns, { seconds, tilted, captioned }: VideoMoment): VideoLayers => {
  const shown = (piece: VideoPiece): number => shownIn(runs[piece], seconds);
  const minimap = shown('minimap');
  const date = shown('date');
  const caption = captioned ? Math.min(fadedIn((seconds - captioned.start) * 1000, FADE_MS), 1 - fadedIn((seconds - captioned.end) * 1000, FADE_MS), date) : 0;
  return {
    title: shown('title'),
    planIntro: shown('planIntro'),
    minimap,
    haze: tilted ? minimap : 0,
    date,
    totals: shown('totals'),
    caption,
    end: shown('end'),
    planEnd: shown('planEnd'),
    dim: shown('dim'),
  };
};
