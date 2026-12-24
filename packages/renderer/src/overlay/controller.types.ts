import type { CoverageMeasure } from '@raillineage/network/coverage.service';
import type { NetworkFacts } from '@raillineage/network/facts.service';
import type { CoverageCells, CoverageDistance, NameLead, Playhead, ReachInfo, RouteInfo, Theme } from '@raillineage/network/facts.types';
import type { CityBoundary } from '@raillineage/schema/boundary.types';
import type { CameraDirector } from '../playback/camera.service';
import type { OverlayResult } from '../transitMap.types';
import type { CoverageLayer } from './coverage.service';
import type { ReachLayer } from './reach.service';
import type { RouteLayer } from './route.service';

/** What the overlay controller draws with, and where it reads the network, the moment and the theme. */
export type OverlayParts = {
  route: Pick<RouteLayer, 'update'>;
  reach: Pick<ReachLayer, 'update'>;
  coverage: Pick<CoverageLayer, 'update' | 'fade'>;
  camera: Pick<CameraDirector, 'fit'>;
  /** The network drawn now. */
  facts: () => NetworkFacts;
  /** The moment the map shows. */
  moment: () => Playhead;
  /** The theme it is drawn in. */
  theme: () => Theme;
  /** Which of a station's names leads its label. */
  nameLead: () => NameLead;
  /** Says what the overlay came to. */
  report: (result: OverlayResult | null) => void;
};

/** What an overlay asked for comes to at a moment: a route's ways and the one shown, a reach, or coverage. */
export type OverlayDrawing = {
  /** A route's every way on the date; none for another overlay. */
  routes: RouteInfo[];
  /** The way shown: the option asked for, or the last there is on the date; `null` for none. */
  shown: number | null;
  /** That way, drawn. */
  route: RouteInfo | null;
  /** Where a reach gets to; `null` for none. */
  reach: ReachInfo | null;
  /** Coverage, measured within the distance asked for, with what it gains if asked, once the outline is in; `null` for none. */
  coverage: { measure: CoverageMeasure; metres: CoverageDistance; gain: boolean } | null;
};

/** The coverage drawn, as worked out at the moment shown: what it is of, its cells, and what it gains. */
export type CoverageShading = {
  /** What it is of (`overlaySubjectOf`): another comes in afresh. */
  subject: string | null;
  /** The city cell by cell: at the moment shown, or, with a gain, by today. */
  cells: CoverageCells;
  /** What it gains by the moment shown (`CoverageGain.gained`); `null` for coverage drawn without. */
  gained: Float32Array | null;
  /** The distance it is measured within. */
  metres: CoverageDistance;
  /** The city's outline. */
  boundary: CityBoundary;
};
