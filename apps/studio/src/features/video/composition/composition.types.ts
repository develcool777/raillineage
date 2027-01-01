import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type { PlanInfo } from '@raillineage/engine/facts.types';
import type { Film } from '@raillineage/map/film.service';
import type { FilmStep } from '@raillineage/map/film.types';
import type { CameraMode, OverlayRequest, ViewMode } from '@raillineage/map/transitMap.types';
import type { VideoPart, YoutubeWords } from '@raillineage/parser/video.types';
import type { VideoScore, VideoSound } from '~/features/video/sound/sound.types';
import type { VideoCut, VideoPadding, VideoSize } from '~/features/video/video.types';
import type { Narration } from '~/features/video/voice/voice.types';

/**
 * What a video is made of, as it opens (`videoProjectOf`): its cut, the plan it plays after its history, how
 * it is seen and how fast, the words it says, each name the city gives the sounds of marked with them
 * (`markedOf`), for the voice to say as given, and its page on YouTube. Its clips come of it (`videoClipsOf`).
 */
export type VideoProject = {
  cut: VideoCut;
  /** The plan it plays after its history; `null` for none. */
  plan: PlanInfo | null;
  /** In 3D, or flat, where a shot sees the map as asked. */
  view: ViewMode;
  /** How fast its plays play, each times its own pace. */
  speed: number;
  /** What it says over its plan (its project's, `CityVideo.narration`). */
  narration: readonly string[];
  /** What it says over its plan's end card (its project's, `CityVideo.closing`). */
  closing: readonly string[];
  /** Its page on YouTube (its project's, `CityVideo.youtube`); `null` for none. */
  youtube: YoutubeWords | null;
};

/**
 * How a shot frames the map (`FRAMINGS`): seen as the video is asked, or flat; its camera going to each
 * change as it plays (`follow`), or still, the whole network in view (`free`); the room it keeps clear at
 * the map's edges for what lies over it, as shares of the frame's size; what it draws over the network;
 * and how the camera comes to it as a shot that holds the network starts, from where the shot before left
 * it, unless that one was framed so: down to the network's heart at street level, or drawn back to the
 * whole of it, over some ms (0 for at once); `null` for staying where it is.
 */
export type VideoFraming = {
  view: 'asked' | 'flat';
  camera: CameraMode;
  padding: VideoPadding;
  overlay: OverlayRequest | null;
  arrives: { at: 'heart' | 'network'; ms: number } | null;
};

/**
 * A shot that holds the network where the play before it left it: for some ms, or, if it waits for its
 * clip's words, said from its clip's start, until some ms after them, if that is longer.
 */
export type ClipHold = { holdsMs: number; afterWordsMs: number | null };

/**
 * A shot that plays its network from its first change to its end: at its pace, times the speed asked;
 * as fast as fits it in some seconds, never slower than a video's own, or slowed until it lasts as long as its
 * clip's words, said from its clip's start, or as it comes; and whether its changes are captioned.
 */
type ClipPlay = { plays: number; fits: 'words' | { within: number } | null; captions: boolean };

/** One shot of a clip on the map's track: how it frames the map, and what it shows of its network. */
export type ClipShot = { framing: VideoFraming; shows: ClipHold | ClipPlay };

/**
 * A piece over the map that clips carry, shown through every clip in a row that shows it, coming in as the
 * first does and going as the next that does not comes, or with the last (`PIECE_MOTIONS`): the minimap,
 * the date card, its totals, the panels, the network's end card, the plan's, and the map dimmed.
 */
export type CarriedPiece = 'minimap' | 'date' | 'totals' | 'panels' | 'end' | 'planEnd' | 'dim';

/** A piece over the map a clip shows for a while from its start, its own: the title, the plan's name. */
export type OwnPiece = 'title' | 'planIntro';

/** A piece over the map. */
export type VideoPiece = CarriedPiece | OwnPiece;

/** How a carried piece comes in and goes, ms (`PIECE_MOTIONS`): as the next clip, which does not show it, comes, or with the last clip that does. */
export type PieceMotion = { inMs: number; outMs: number; goes: 'asTheNextComes' | 'withItsClip' };

/** A sound a clip makes, some ms after its start or after its words. */
export type ClipSound = { sound: VideoSound; afterMs: number; after: 'start' | 'words' };

/**
 * One clip of a video, one stretch of it (`videoClipsOf`): the part of the video it is, which a chapter may start
 * at and the timeline names (`CLIP_LABELS`); whether it shows the network as built or with the plan laid on it;
 * its shots on the map's track, in order; the pieces it lays over the map, carried or its own; its sounds; the
 * music's level from its start, held from there (`null` for as it was); and the sentences it says from its start.
 */
export type VideoClip = {
  part: VideoPart;
  network: 'built' | 'planned';
  shots: readonly [ClipShot, ...ClipShot[]];
  pieces: { shows: readonly CarriedPiece[]; own: readonly { piece: OwnPiece; forMs: number }[] };
  sounds: readonly ClipSound[];
  music: number | null;
  says: readonly string[];
};

/** The networks a video shows: the city's as built, and with the plan it plays laid on it, `null` for none. */
export type VideoNetworks = { built: NetworkFacts; planned: NetworkFacts | null };

/** How a video's clips are seen: as asked, how fast its plays play, and the frame's size. */
export type VideoSeen = Pick<VideoProject, 'view' | 'speed'> & { size: VideoSize };

/**
 * A clip where its video's film places it: its place among the clips, its first shot's among the film's,
 * when it starts and how long it lasts, seconds, and its words as it says them (`narrationOf`).
 */
export type PlacedClip = VideoClip & { place: number; firstShot: number; start: number; seconds: number; said: Narration };

/**
 * A piece shown over clips, or a clip's own for a while: from when, and to when, seconds into the video, its
 * fades within (`shownIn`), `Infinity` for staying when the video is over; how long it takes to come in and
 * to go, ms; and the place of the clip it starts in.
 */
export type PieceRun = { from: number; to: number; inMs: number; outMs: number; clip: number };

/** Each piece's runs over a video, in order (`runsOf`). */
export type PieceRuns = Record<VideoPiece, readonly PieceRun[]>;

/**
 * A video composed (`compositionOf`): its clips where its film places them, the film, each piece's runs over
 * them, the changes it captions, its score and its length, seconds.
 */
export type VideoComposition = {
  clips: readonly PlacedClip[];
  film: Film;
  runs: PieceRuns;
  captioned: readonly FilmStep[];
  score: VideoScore;
  length: number;
};
