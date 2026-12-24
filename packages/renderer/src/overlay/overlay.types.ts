import type { CoverageCells, Names } from '@raillineage/network/facts.types';
import type { StationId } from '@raillineage/schema/network.types';
import type { OutlineFeature } from '../layers/snapshot.types';

/** How a route marks a stop: one it passes, one where a ride begins (its start, or a change), or its end. */
export type RouteStopKind = 'pass' | 'board' | 'end';

/** A station's names at the moment drawn (`FactsAt.names`): what a route's or a reach's stops are labelled with. */
export type StationNamer = (station: StationId) => Names;

/** A stop on a route, as the map marks it. */
export type RouteStopMark = {
  station: StationId;
  kind: RouteStopKind;
  /** The colour of the line it is on: for a change, the line boarded there. */
  color: string;
};

/** Pixels to draw, row by row, RGBA. */
export type CoverageImage = { width: number; height: number; pixels: Uint8ClampedArray };

/** What coverage gains, as far as it has spread: each cell's metres to the station that brings it (`CoverageGain.gained`), and how far out it has reached. */
export type GainSpread = { gained: Float32Array; reached: number };

/** How far coverage has come in: how strongly it shows, 0..1, and how far what it gains has spread, 0..1 (1 for coverage without a gain). */
export type CoverageMotion = { opacity: number; spread: number };

/** What the layer draws: the heatmap where it lies, or nothing. */
export type CoverageDrawing = { image: CoverageImage; corners: CoverageCells['corners']; outline: OutlineFeature[] } | null;
