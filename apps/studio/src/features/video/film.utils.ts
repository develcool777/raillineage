import { COVERAGE_DEFAULT_METRES } from '@raillineage/engine/coverage.constants';
import type { NetworkFacts } from '@raillineage/engine/facts.service';
import { Film } from '@raillineage/map/film.service';
import type { FilmShot, ShotMove, ShotSeen } from '@raillineage/map/film.types';
import type { OverlayRequest, ViewMode } from '@raillineage/map/transitMap.types';
import { required } from '@raillineage/utils/required.utils';
import { FINALE_RISE_MS, OPENING_REVEAL_MS, SHORT_HISTORY_SECONDS, VIDEO_SPEED, WHOLE_FIT_MS } from '~/features/video/video.constants';
import type { VideoBeat, VideoFraming, VideoNetworks, VideoOpening, VideoSaid, VideoScene, VideoSize } from '~/features/video/video.types';
import { sceneMsOf, videoCutOf, videoPaddingOf } from '~/features/video/video.utils';
import { NARRATION_FIT } from '~/features/video/voice/voice.constants';
import type { Narration } from '~/features/video/voice/voice.types';
import { narratedPaceOf } from '~/features/video/voice/voice.utils';

/** How fast a video's plays play, 1 at 1×: its history, and the plan after it. */
type PlaySpeeds = { history: number; plan: number };

/** The scenes that look at the whole network, framing it as they start unless the beat before framed it so. */
const WHOLE_SCENES: ReadonlySet<VideoScene> = new Set(['insights', 'overview', 'end', 'outro']);

/**
 * How the map is seen in a beat, and how its camera follows what plays: as asked close in at the
 * network's heart and following what plays, flat for anything else, the whole network in view; the
 * camera going to every change, but in a timelapse, which holds the whole network as it plays; never
 * standing still while it plays in 3D, drifting round what it looks at while nothing else moves it;
 * framing clear of what lies over the map (`videoPaddingOf`).
 *
 * @param framing - How the beat frames the map.
 * @param asked - How the video was asked to be seen.
 * @param size - The video's size.
 * @returns The view, the camera, its drift and the room it keeps.
 */
const framedSeenOf = (framing: VideoFraming, asked: ViewMode, size: VideoSize): ShotSeen => ({
  viewMode: framing === 'playing' || framing === 'closeUp' ? asked : '2d',
  camera: framing === 'timelapse' ? 'free' : 'follow',
  drift: true,
  padding: videoPaddingOf(size, framing),
});

/**
 * The coverage a video draws on its map in a beat, which the map draws once it has the city's outline
 * (`MapProps.boundary`): with the panels round it, the city's; in a plan's finale, today's, and what the
 * plan gains on it spreading over it as the camera rises to the whole network, so the end card's figures
 * are the map's (`planGainOf`); none while anything plays.
 *
 * @param framing - How the beat frames the map.
 * @returns The coverage asked for, or `null` for none.
 */
const coverageShownIn = (framing: VideoFraming): OverlayRequest | null => {
  if (framing === 'insights') return { kind: 'coverage', metres: COVERAGE_DEFAULT_METRES };
  return framing === 'finale' ? { kind: 'coverage', metres: COVERAGE_DEFAULT_METRES, gain: true } : null;
};

/**
 * The camera's own move as a beat that holds the network starts, from where the beat before left it: ready,
 * down to the network's heart (`FactsAt.heart`) at street level at once, or, with no station on the map,
 * the whole network framed at once; the title, rising from there to the whole network as it shows
 * (`OPENING_REVEAL_MS`); a beat that looks at the whole network (the panels, the overview, the end card and
 * the outro), unless the one before framed it so already, its camera going on as it was (in a plan's finale,
 * the network beside the plan's end card): the finale rising to it slowly (`FINALE_RISE_MS`), any other
 * drawing back to it (`WHOLE_FIT_MS`). Any other beat leaves the camera where it is.
 *
 * @param script - The video's beats.
 * @param place - The beat's place among them.
 * @param shown - The network it shows.
 * @returns The move; `null` for none.
 */
const beatMoveOf = (script: readonly VideoBeat[], place: number, shown: NetworkFacts): ShotMove | null => {
  const beat = required(script[place], `the video's beat ${place}`);
  if (beat.scene === 'ready') {
    const heart = shown.asOf(shown.playheads.end()).heart();
    return heart ? { closesUp: heart, ms: 0 } : { frames: 'network', ms: 0 };
  }
  if (beat.scene === 'title') return { frames: 'network', ms: OPENING_REVEAL_MS };
  if (!WHOLE_SCENES.has(beat.scene) || script[place - 1]?.framing === beat.framing) return null;
  return { frames: 'network', ms: beat.framing === 'finale' ? FINALE_RISE_MS : WHOLE_FIT_MS };
};

/**
 * What a beat shows of its network: the history and the plan played from their start at their speeds;
 * any other beat the network held where the play before it left it, at its end, for as long as the beat
 * shows (`sceneMsOf`), the camera on its own move first (`beatMoveOf`). Ready and over hold it for no time:
 * the one sets where the camera opens, the other where the video ends.
 *
 * @param script - The video's beats.
 * @param place - The beat's place among them.
 * @param shown - The network it shows.
 * @param speeds - How fast the history and the plan play.
 * @param closing - What the video says over its end card, which it shows until said.
 * @returns What it shows.
 */
const beatShowsOf = (script: readonly VideoBeat[], place: number, shown: NetworkFacts, speeds: PlaySpeeds, closing: Narration): FilmShot['shows'] => {
  const { scene } = required(script[place], `the video's beat ${place}`);
  if (scene === 'history') return { plays: shown.playheads.start(), speed: speeds.history };
  if (scene === 'plan') return { plays: shown.playheads.start(), speed: speeds.plan };
  return { holds: shown.playheads.end(), seconds: (sceneMsOf(scene, closing) ?? 0) / 1000, move: beatMoveOf(script, place, shown) };
};

/**
 * A video's shots, beat by beat (`videoScriptOf`): each on the network as built, or with the video's plan
 * laid on it where the beat lays it; showing it as the beat does (`beatShowsOf`), seen as the beat frames the
 * map (`framedSeenOf`), its coverage drawn where the beat draws it (`coverageShownIn`).
 *
 * @param script - The video's beats.
 * @param networks - The network as built, and with the video's plan laid on it.
 * @param asked - How the video was asked to be seen, and its size.
 * @param speeds - How fast the history and the plan play.
 * @param closing - What the video says over its end card.
 * @returns The shots, one a beat.
 */
export const videoShotsOf = (
  script: readonly VideoBeat[],
  networks: VideoNetworks,
  asked: Pick<VideoOpening, 'viewMode' | 'size'>,
  speeds: PlaySpeeds,
  closing: Narration,
): FilmShot[] =>
  script.map((beat, place) => {
    const facts = beat.plan ? required(networks.planned ?? undefined, 'the network with its plan laid on it') : networks.built;
    return {
      facts,
      shows: beatShowsOf(script, place, facts, speeds, closing),
      seen: framedSeenOf(beat.framing, asked.viewMode, asked.size),
      overlay: coverageShownIn(beat.framing),
    };
  });

/**
 * A video as a film (`Film`), every frame of it known at once: its shots (`videoShotsOf`), the history at
 * the speed asked and the plan faster, at its pace; measured so, then made again where that is not how fast
 * they play: a Short's history as fast as fits it in `SHORT_HISTORY_SECONDS`, never slower than a video's
 * own (`VIDEO_SPEED`), its camera free, so as long at any speed but for its speed; and a plan that says
 * something slowed until it lasts as long as its narration (`narratedPaceOf`, `NARRATION_FIT`).
 *
 * @param script - The video's beats.
 * @param networks - The network as built, and with the video's plan laid on it.
 * @param asked - How the video was asked to be seen and how fast, and its size.
 * @param said - What it says over its plan and over its end card.
 * @returns The film.
 */
export const videoFilmOf = (
  script: readonly VideoBeat[],
  networks: VideoNetworks,
  asked: Pick<VideoOpening, 'viewMode' | 'size' | 'speed'>,
  said: VideoSaid,
): Film => {
  const filmed = (speeds: PlaySpeeds): Film => new Film(videoShotsOf(script, networks, asked, speeds, said.closing), asked.size);
  const plan = script.findIndex(beat => beat.scene === 'plan');
  let speeds: PlaySpeeds = { history: asked.speed, plan: asked.speed * (script[plan]?.pace ?? 1) };
  let film = filmed(speeds);
  if (videoCutOf(asked.size) === 'short') {
    const history = script.findIndex(beat => beat.scene === 'history');
    const fitted = Math.max(VIDEO_SPEED, (film.secondsOf(history) * speeds.history) / SHORT_HISTORY_SECONDS);
    if (fitted !== speeds.history) {
      speeds = { ...speeds, history: fitted };
      film = filmed(speeds);
    }
  }
  if (plan === -1) return film;
  for (let measure = 0; measure < NARRATION_FIT.measures; measure++) {
    const lasts = film.secondsOf(plan);
    if (lasts >= said.narration.seconds - NARRATION_FIT.seconds) return film;
    speeds = { ...speeds, plan: asked.speed * narratedPaceOf(speeds.plan / asked.speed, lasts, said.narration) };
    film = filmed(speeds);
  }
  return film;
};
