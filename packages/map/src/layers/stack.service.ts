import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type { LineId } from '@raillineage/parser/network.types';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { MotionLayer } from '../motion/motion.service';
import { CoverageLayer } from '../overlay/coverage.service';
import { ReachLayer } from '../overlay/reach.service';
import { RouteLayer } from '../overlay/route.service';
import type { ShownAt } from '../playback/position.types';
import type { MapText } from '../transitMap.types';
import { basemapFont, recolorBasemap, showBasemap } from './basemap.utils';
import { BuildingsLayer } from './buildings.service';
import type { MapLayer } from './layer.service';
import { ActiveStepLayer, NetworkLayer } from './network.service';
import { PillLayer } from './pills.service';
import type { MoverKind } from './stack.types';
import { StationLayer } from './stations.service';
import type { BasemapShown, Palette } from './theme.types';
import { TRAIN_STYLE } from './trains.constants';

/**
 * The map's layer groups, one of each for the map's whole life, whichever network they draw: made
 * with the map, installed once its style has loaded, in their order, bottom to top. What holds across
 * the groups, a theme and the network as a backdrop, is applied here.
 */
export class MapLayers {
  /** The network already on the map. */
  public readonly network: NetworkLayer;
  /** What the playing step draws. */
  public readonly activeStep: ActiveStepLayer;
  /** What moves on the map every frame: the trains, when turned on. */
  public readonly motion: MotionLayer<MoverKind>;
  /** Stations, labels, pulses and the selection ring. */
  public readonly stations: StationLayer;
  /** When each stretch closed for a spell is back, written over the stations. */
  public readonly pills: PillLayer;
  /** A route over the network. */
  public readonly route: RouteLayer;
  /** How far one gets from a station. */
  public readonly reach: ReachLayer;
  /** How much of the city is near a station. */
  public readonly coverage: CoverageLayer;
  /** The basemap's buildings, standing in 3D: they fade in and out on the frames' clock, drawn each frame. */
  public readonly buildings: BuildingsLayer;
  /** The map they are drawn on. */
  private readonly map: MapLibreMap;

  public constructor(map: MapLibreMap, facts: () => NetworkFacts, shown: () => ShownAt, text: () => MapText) {
    this.map = map;
    this.network = new NetworkLayer(map);
    this.activeStep = new ActiveStepLayer(map);
    this.pills = new PillLayer(map);
    this.motion = new MotionLayer(map, { trains: TRAIN_STYLE });
    this.route = new RouteLayer(map);
    this.reach = new ReachLayer(map);
    this.coverage = new CoverageLayer(map);
    this.buildings = new BuildingsLayer(map);
    // Asked of the network drawn now: another has its own stations and lines. A station's names are the
    // facts' answer at the moment shown, or the one asked, as the app's text writes them.
    this.stations = new StationLayer(
      map,
      station => facts().coordinateOf(station),
      (station, moment = shown()) => text().names(facts().namesAt(station, moment)),
      (first, second) => facts().compareLines(first, second),
    );
  }

  /** The style has loaded: adds every group, bottom to top. */
  public install(): void {
    const font = basemapFont(this.map);
    for (const layer of this.stack) layer.install(font);
  }

  /**
   * Colours the basemap and every group for a theme.
   *
   * @param palette - The theme's colours.
   * @param basemap - Whether the basemap names its streets and places, and how much of the city it shows.
   */
  public applyTheme(palette: Palette, basemap: BasemapShown): void {
    recolorBasemap(this.map, palette, basemap);
    for (const layer of this.stack) layer.applyPalette(palette);
  }

  /**
   * Names the basemap's streets and places or leaves them unnamed, and shows all of the city or its land
   * and water alone.
   *
   * @param basemap - Whether it names them, and how much of the city it shows.
   */
  public showBasemap(basemap: BasemapShown): void {
    showBasemap(this.map, basemap);
  }

  /**
   * Stands the buildings and the trains up, as the map is seen in 3D, or lays them down.
   *
   * @param standing - Whether they stand.
   */
  public stand(standing: boolean): void {
    this.buildings.show(standing);
    this.motion.stand(standing);
  }

  /**
   * Fades the network behind what is drawn over it; else brings forward the lines in focus.
   *
   * @param backdrop - The network is a backdrop: a route or a reach is drawn over it.
   * @param focusedLines - The lines in focus; `null` for every line.
   */
  public applyBackdrop(backdrop: boolean, focusedLines: LineId[] | null): void {
    this.network.focus(backdrop ? [] : focusedLines);
    this.pills.focus(backdrop ? [] : focusedLines);
    this.motion.focus(backdrop ? [] : focusedLines);
    this.stations.fade(backdrop);
  }

  /** The groups, bottom to top. */
  private get stack(): MapLayer[] {
    return [this.coverage, this.buildings, this.network, this.activeStep, this.motion, this.stations, this.pills, this.route, this.reach];
  }
}
