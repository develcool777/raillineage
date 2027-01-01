import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type { ChangeInfo, Playhead } from '@raillineage/engine/facts.types';
import type { StationId } from '@raillineage/parser/network.types';
import type { MapProps, OverlayRequest } from '../transitMap.types';

/** How a shot sees the map: flat or in 3D, how its camera follows a play, whether it drifts, and the room it keeps round what it frames. */
export type ShotSeen = Pick<MapProps, 'viewMode' | 'camera' | 'drift' | 'padding'>;

/**
 * The camera's own move as a held shot starts, from where the shot before left it, over some ms (0 for at
 * once): drawn back to frame the whole network, or down to a station at street level.
 */
export type ShotMove = { frames: 'network'; ms: number } | { closesUp: StationId; ms: number };

/**
 * One shot of a film: a network held at a moment for some seconds, its camera's own move first, if it
 * has one; or played from a moment to its end at a speed, its camera the play's (`CameraPlan`). Either is
 * seen its way, with what is drawn over it.
 */
export type FilmShot = {
  /** The network shown. */
  facts: NetworkFacts;
  /** What it shows: the network held at a moment, or played from one. */
  shows: { holds: Playhead; seconds: number; move: ShotMove | null } | { plays: Playhead; speed: number };
  seen: ShotSeen;
  /** What is drawn over the network; `null` for nothing. */
  overlay: OverlayRequest | null;
};

/**
 * A change as a film plays it, seconds into the film: its network and the change, as the network lists it; when
 * its step starts, the camera setting off for it, starts to draw, and ends; and when each station it brings on
 * comes (`arrivalsOf`). What a video captions, sounds and starts a chapter at.
 */
export type FilmStep = {
  facts: NetworkFacts;
  /** The change, as its network lists it (`NetworkFacts.changes`): its place in the history, its date, its line. */
  change: ChangeInfo;
  start: number;
  drawStart: number;
  end: number;
  arrivals: readonly number[];
};

/**
 * The props a film has at a time (`Film.propsAt`): its shot's network, where its play stands, how it is
 * seen, what is over it, no panel over the map's edges (its frame is the map's whole), and the film there.
 */
export type FilmProps = Pick<MapProps, 'facts' | 'time' | 'viewMode' | 'camera' | 'drift' | 'padding' | 'overlay' | 'cover' | 'speed' | 'film'>;
