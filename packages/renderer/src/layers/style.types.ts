import type { NetworkGeometry } from '@raillineage/engine/geometry.types';
import type { LineIdentity, Scene, SceneMoment } from '@raillineage/engine/scene.types';
import type { LineId } from '@raillineage/parser/network.types';
import type { BaseNetwork } from '../steps/animation.types';

/** Everything that decides how a line looks in a frame. */
export type RenderState = {
  /** Where the network's track and stations are, by id (the facts'). */
  geometry: NetworkGeometry;
  /** The network as the map draws it at a moment (the facts', `NetworkFacts.scene`): who each line is, at the state's own. */
  scene: (moment: SceneMoment) => Scene;
  /** A line's name (the facts', `NetworkFacts.line`), for the words said of a station. */
  lineName: (line: LineId) => string;
  cursor: number;
  /** What the step playing asks of the network under it, at its phase. */
  base: BaseNetwork;
  /** A line's own colour in the current theme. */
  baseColor: (line: LineId) => string;
};

/** The colour a line is drawn in a frame, by who it is (`colorsAsDrawn`). */
export type LineColors = (identity: LineIdentity) => string;

/** A line as drawn: the id it is drawn as and its colour now. */
export type ResolvedLine = { id: LineId; color: string };

/** The (effective) lines on each segment, by its id, in side-by-side order. */
export type SideBySide = Scene['sideBySide'];
