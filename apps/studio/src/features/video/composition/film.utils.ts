import type { NetworkFacts } from '@raillineage/engine/facts.service';
import { Film } from '@raillineage/map/film.service';
import type { FilmShot, ShotMove, ShotSeen } from '@raillineage/map/film.types';
import { required } from '@raillineage/utils/required.utils';
import { FIT } from '~/features/video/composition/composition.constants';
import type { ClipShot, VideoClip, VideoFraming, VideoNetworks, VideoSeen } from '~/features/video/composition/composition.types';
import { VIDEO_SPEED } from '~/features/video/video.constants';
import type { VideoPadding, VideoSize } from '~/features/video/video.types';
import type { Narration } from '~/features/video/voice/voice.types';
import { spokenSpanOf } from '~/features/video/voice/voice.utils';

/** A clip's shot laid on its video's film: the clip's place, and the network the shot shows. */
type LaidShot = { shot: ClipShot; clip: number; facts: NetworkFacts };

/** How a shot is measured as its film is made so far: how long it lasts, and how long its clip has played before it, seconds; and its clip's words. */
type Measured = { lasts: number; sinceClip: number; words: Narration };

/**
 * Room the camera keeps clear on a video of a size, so what it frames is never under what lies over
 * the map: the date and a caption, the panels, or a plan's end card.
 *
 * @param size - The video's size.
 * @param shares - The room at each edge, as shares of its size (`VideoFraming.padding`).
 * @returns The room at each edge, pixels.
 */
export const videoPaddingOf = (size: VideoSize, shares: VideoPadding): VideoPadding => ({
  top: Math.round(size.height * shares.top),
  bottom: Math.round(size.height * shares.bottom),
  left: Math.round(size.width * shares.left),
  right: Math.round(size.width * shares.right),
});

/**
 * How fast a play plays to last some seconds, as a pace of the speed asked, from how long it lasts at a
 * pace: at that pace, or slower, the whole of it evenly, if it would not last them; never faster. Its
 * length is its film's (`videoFilmOf`), its camera's every move planned ahead; slowed so, all of it lasts
 * longer but the camera's shortest moves (`MIN_MOVE_MS`), so it comes near them, and nearer measured
 * again (`FIT`).
 *
 * @param pace - The pace it was measured at (`ClipPlay.plays`, at first).
 * @param seconds - How long it lasts at that pace, seconds.
 * @param needed - How long it must last, seconds.
 * @returns The pace.
 */
export const fittedPaceOf = (pace: number, seconds: number, needed: number): number => (needed <= 0 ? pace : Math.min(pace, (pace * seconds) / needed));

/**
 * Each clip's shots, in order, on the network the clip shows: as built, or with the video's plan laid on it.
 *
 * @param clips - The video's clips.
 * @param networks - The network as built, and with the video's plan laid on it.
 * @returns The shots, the film's in order.
 * @throws {Error} For a clip showing the plan with no network laid with it.
 */
const laidShotsOf = (clips: readonly VideoClip[], networks: VideoNetworks): LaidShot[] =>
  clips.flatMap((clip, place) => {
    const facts = clip.network === 'planned' ? required(networks.planned ?? undefined, 'the network with its plan laid on it') : networks.built;
    return clip.shots.map(shot => ({ shot, clip: place, facts }));
  });

/**
 * How a shot sees the map, as its framing does: as asked, or flat; its camera going to each change, or
 * still; never standing still while it plays in 3D, drifting round what it looks at while nothing else moves
 * it; and clear of what lies over the map (`videoPaddingOf`).
 *
 * @param framing - How it frames the map.
 * @param seen - How the video was asked to be seen, and its size.
 * @returns The view, the camera, its drift and the room it keeps.
 */
const framedSeenOf = (framing: VideoFraming, seen: VideoSeen): ShotSeen => ({
  viewMode: framing.view === 'asked' ? seen.view : '2d',
  camera: framing.camera,
  drift: true,
  padding: videoPaddingOf(seen.size, framing.padding),
});

/**
 * The camera's own move as a shot that holds its network starts, from where the shot before left it, as
 * its framing comes to it (`VideoFraming.arrives`): down to the network's heart (`FactsAt.heart`) at street
 * level, or, with no station on the map, the whole network framed; or drawn back to the whole network.
 * None if the shot before was framed so: the camera goes on as it was.
 *
 * @param framing - How the shot frames the map.
 * @param before - How the shot before it framed it; `undefined` for the first.
 * @param shown - The network it shows.
 * @returns The move; `null` for none.
 */
const arrivalOf = (framing: VideoFraming, before: VideoFraming | undefined, shown: NetworkFacts): ShotMove | null => {
  const { arrives } = framing;
  if (!arrives || before === framing) return null;
  const heart = arrives.at === 'heart' ? shown.asOf(shown.playheads.end()).heart() : null;
  return heart ? { closesUp: heart, ms: arrives.ms } : { frames: 'network', ms: arrives.ms };
};

/**
 * The film's shots, as laid: a play from its network's first change at its speed, or the network held where
 * the play before it left it, at its end, for its seconds, the camera on its own move first (`arrivalOf`);
 * each seen as its framing sees the map (`framedSeenOf`), with what it draws over the network.
 *
 * @param laid - The shots, laid.
 * @param timings - How each lasts: a play's speed, a hold's seconds.
 * @param seen - How the video was asked to be seen, and its size.
 * @returns The film's shots.
 */
const filmShotsOf = (laid: readonly LaidShot[], timings: readonly number[], seen: VideoSeen): FilmShot[] =>
  laid.map(({ shot, facts }, place) => {
    const timing = required(timings[place], `the timing of shot ${place}`);
    const shows: FilmShot['shows'] =
      'plays' in shot.shows
        ? { plays: facts.playheads.start(), speed: timing }
        : { holds: facts.playheads.end(), seconds: timing, move: arrivalOf(shot.framing, laid[place - 1]?.shot.framing, facts) };
    return { facts, shows, seen: framedSeenOf(shot.framing, seen), overlay: shot.framing.overlay };
  });

/**
 * How a shot lasts, once fitted, measured on its film as made so far: a hold its clip's words wait for held
 * until a while after them, said from its clip's start, if that is longer than its own; a play to fit some
 * seconds as fast as fits it in them, never slower than a video's own (`VIDEO_SPEED`); a play to fit its
 * clip's words slowed until it lasts as long as they take, from where it starts in its clip (`fittedPaceOf`),
 * or as it was once it comes within `FIT.seconds` of them; any other as it was.
 *
 * @param shows - What the shot shows.
 * @param timing - How it lasts now: a play's speed, a hold's seconds.
 * @param measured - How long it lasts, how long its clip has played before it, and its clip's words.
 * @param seen - How fast the video was asked to play.
 * @returns How it lasts: a play's speed, a hold's seconds.
 */
const fittedOf = (shows: ClipShot['shows'], timing: number, measured: Measured, seen: Pick<VideoSeen, 'speed'>): number => {
  if ('holdsMs' in shows) {
    const span = spokenSpanOf(measured.words);
    if (shows.afterWordsMs === null || !span) return timing;
    return Math.max(shows.holdsMs, span.toMs + shows.afterWordsMs - measured.sinceClip * 1000) / 1000;
  }
  if (shows.fits === null) return timing;
  if (shows.fits !== 'words') return Math.max(VIDEO_SPEED, (measured.lasts * timing) / shows.fits.within);
  const needed = measured.words.seconds - measured.sinceClip;
  return measured.lasts >= needed - FIT.seconds ? timing : seen.speed * fittedPaceOf(timing / seen.speed, measured.lasts, needed);
};

/**
 * A video as a film (`Film`), every frame of it known at once: each clip's shots in turn, every play at its
 * pace times the speed asked, every hold its own time; measured so, then made again shot by shot where that
 * is not how long it lasts (`fittedOf`), each measured again until it lasts as its fit asks, as many times
 * as `FIT` lets: a Short's history as fast as fits it in its seconds, its camera free, so as long at any speed
 * but for its speed, at its first measure; a play its clip's words are said over slowed until it lasts as
 * long as they take, nearer at each; an end card held for its words, at its first. A shot fitted leaves the
 * shots before it as they were.
 *
 * @param clips - The video's clips.
 * @param networks - The network as built, and with the video's plan laid on it.
 * @param seen - How the video was asked to be seen and how fast, and its size.
 * @param said - Each clip's words as it says them, in the clips' order (`narrationOf`).
 * @returns The film.
 */
export const videoFilmOf = (clips: readonly VideoClip[], networks: VideoNetworks, seen: VideoSeen, said: readonly Narration[]): Film => {
  const laid = laidShotsOf(clips, networks);
  const filmed = (timings: readonly number[]): Film => new Film(filmShotsOf(laid, timings, seen), seen.size);
  let timings = laid.map(({ shot: { shows } }) => ('plays' in shows ? seen.speed * shows.plays : shows.holdsMs / 1000));
  let film = filmed(timings);
  for (const [place, { shot, clip }] of laid.entries()) {
    const words = required(said[clip], `the words of clip ${clip}`);
    const first = laid.findIndex(each => each.clip === clip);
    const measured = () => ({ lasts: film.secondsOf(place), sinceClip: film.startOf(place) - film.startOf(first), words });
    let timing = required(timings[place], `the timing of shot ${place}`);
    let fitted = fittedOf(shot.shows, timing, measured(), seen);
    for (let measure = 1; fitted !== timing && measure <= FIT.measures; measure++) {
      timings = timings.with(place, fitted);
      film = filmed(timings);
      timing = fitted;
      fitted = fittedOf(shot.shows, timing, measured(), seen);
    }
  }
  return film;
};
