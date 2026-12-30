import type { StationChange } from '@raillineage/engine/facts.types';
import type { StationId } from '@raillineage/parser/network.types';
import type { FeatureCollection, HeadProperties, LineFeature, NetworkSnapshot, PointFeature, StationLines } from '../layers/snapshot.types';
import type { RenderState } from '../layers/style.types';

/**
 * The network under a step, as the step has it at its phase: whether the step has its say over the map
 * yet, which the engine's scene then applies as its kind does (`SceneMoment.stepping`), and how far
 * lines it draws as their own have blended. A frame builds the map's network by it, and builds again
 * only when it differs (`sameBase`).
 */
export type BaseNetwork = {
  /** The step has its say over the map under it: its track makes room or leaves, its lines are drawn as their own. */
  stepping: boolean;
  /** How far lines have blended from what they were drawn as into their own colours, 0 to 1; `null` with none blending. */
  blend: number | null;
};

/** One frame of a playing step. */
export type StepFrame = {
  state: RenderState;
  snapshot: NetworkSnapshot;
  /** How far through its drawing time the change is, linear: 0 before it starts drawing, 1 once drawn. Each kind eases it as it draws. */
  progress: number;
  /** How far the highlight has faded after drawing, 0..1. */
  holdProgress: number;
};

/** What a playing step adds to the map in one frame. */
export type StepDrawing = {
  /** Track drawn whole: changes only when a segment is done, so it is sent to the map that seldom. */
  lines: FeatureCollection<LineFeature>;
  /** Track still growing or retracting this frame: a few metres, sent every frame. */
  growing: FeatureCollection<LineFeature>;
  /** How wide new track still stands out, 0..1, fading as the step holds: the same for all of it, so a paint value, never data. */
  highlight: number;
  /** How strongly the marks of the spell the step starts or ends show, 0..1, on its track (`SceneClosure.stepping`): a paint value, as `highlight`. */
  marks: number;
  heads: FeatureCollection<PointFeature<HeadProperties>>;
  /** Stations the step has reached so far, with the lines it adds to them. */
  reached: Map<StationId, StationLines>;
  /** Stations new in this step: pulse and label them. */
  highlighted: Set<StationId>;
  /**
   * Station → seconds at 1× since the step got to it, in the play's time: its front reached it, it
   * opened, came back or took its new name there, or the step started to take it off the map or out of
   * service; negative before then. A station's pop-in and its ring are timed by it.
   */
  since: Map<StationId, number>;
  /** Station → opacity while it closes: labelled at any zoom. */
  fading: Map<StationId, number>;
  /** Station → how far out of service it has gone, 0..1, while a spell starts: it stays, hollow, labelled at any zoom. */
  outOfService: Map<StationId, number>;
  /** Station → what it does of its own, while it is on the map: a card at it says so. */
  changed: Map<StationId, StationChange>;
  /** Transfers the step has linked so far, a station it reached to one on the map: drawn as the network's are. */
  links: FeatureCollection<LineFeature>;
  /** The stations at either end of those links: drawn as interchanges from then on. */
  linked: Set<StationId>;
};
