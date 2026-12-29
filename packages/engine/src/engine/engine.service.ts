import type { City } from '@raillineage/parser/city.types';
import type { LineId } from '@raillineage/parser/network.types';
import type { BuiltPlan } from '@raillineage/parser/plan.types';
import type { NetworkStats } from '../facts/facts.types';
import { trainRunsAt } from '../trains/routes.utils.ts';
import { TrainService } from '../trains/trains.service.ts';
import type { LineGap } from './engine.types';
import { statsAt } from './history.utils.ts';
import { NetworkIndex } from './index.service.ts';
import { Timeline } from './timeline.service.ts';

/**
 * The raw network through time, of one way its city is shown (its lines hidden, a plan built on it or
 * none): its track and stations indexed (`index`) and its history as steps (`timeline`, each opening's
 * growth with them), whatever day it is asked about. The city's engine makes one for each way it is
 * shown, once (`CityEngine`), and `NetworkFacts` answers every question from it, keeping it to itself:
 * it is none of the engine's exports, and none of its answers.
 */
export class NetworkEngine {
  /** The network, indexed: its plan built on it, if one is. */
  public readonly index: NetworkIndex;
  /** Its history as steps, planned ones last. */
  public readonly timeline: Timeline;
  /** The network's size at each cursor asked about: a change drawn is asked for at every hundredth of it. */
  private readonly sizes = new Map<number, NetworkStats>();

  /**
   * @param city - The city: with its lines hidden left out (`withLinesHidden`).
   * @param built - One of its plans built on it (`buildPlan`), or none.
   * @param gaps - The stretches of time each line is left out: the years it was drawn as a line hidden.
   */
  public constructor(city: City, built: BuiltPlan | null, gaps: ReadonlyMap<LineId, readonly LineGap[]> = new Map()) {
    this.index = new NetworkIndex(built?.city ?? city, { sections: built?.sections, gaps });
    this.timeline = new Timeline(this.index);
  }

  /**
   * The network's size at a cursor, counted once.
   *
   * @param cursor - The cursor.
   * @returns Its stations, km of track and lines.
   */
  public statsAt(cursor: number): NetworkStats {
    const known = this.sizes.get(cursor);
    if (known) return known;
    const size = statsAt(this.index, this.timeline, cursor);
    this.sizes.set(cursor, size);
    return size;
  }

  /**
   * The trains the network runs at a moment.
   *
   * @param cursor - The cursor: the track open then.
   * @returns Its trains.
   */
  public trainService(cursor: number): TrainService {
    return new TrainService(trainRunsAt(this.index, this.timeline, cursor));
  }
}
