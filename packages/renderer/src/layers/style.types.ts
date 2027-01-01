import type { NetworkEngine } from '@raillineage/engine/engine.service';
import type { NetworkGeometry } from '@raillineage/engine/geometry.types';
import type { LineIdentity } from '@raillineage/engine/scene.types';
import type { LineId } from '@raillineage/parser/network.types';
import type { BaseNetwork } from '../steps/animation.types';

/** Everything that decides how a line looks in a frame. */
export type RenderState = {
  /** Where the network's track and stations are, by id (the facts'). */
  geometry: NetworkGeometry;
  /** The network, for its lines' names. */
  index: NetworkEngine['index'];
  timeline: NetworkEngine['timeline'];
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

/** Per segment index, the (effective) lines on it in side-by-side order (`Scene.sideBySide`). */
export type SideBySide = ReadonlyMap<number, readonly LineId[]>;
